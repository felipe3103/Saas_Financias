using System.Net.Mail;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SaasStarter.Api.Extensions;
using SaasStarter.Application.Common;
using SaasStarter.Application.Organizations;
using SaasStarter.Domain.Entities;
using SaasStarter.Domain.Enums;
using SaasStarter.Infrastructure.Persistence;

namespace SaasStarter.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/organizations")]
[Route("api/portfolios")]
public sealed class OrganizationsController(AppDbContext dbContext) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<OrganizationResponse>>> GetOrganizations(CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var isPlatformAdmin = User.IsPlatformAdmin();

        IReadOnlyList<OrganizationListItem> organizationsList = isPlatformAdmin
            ? await dbContext.Organizations
                .AsNoTracking()
                .OrderBy(organization => organization.Name)
                .Select(organization => new OrganizationListItem(
                    organization.Id,
                    organization.Name,
                    organization.Slug,
                    organization.Description,
                    organization.Memberships
                        .Where(membership => membership.UserAccountId == userId)
                        .Select(membership => (OrganizationRole?)membership.Role)
                        .FirstOrDefault(),
                    organization.CreatedAtUtc,
                    organization.UpdatedAtUtc,
                    organization.Memberships.Count()))
                .ToListAsync(cancellationToken)
            : await dbContext.OrganizationMemberships
                .AsNoTracking()
                .Where(membership => membership.UserAccountId == userId)
                .OrderBy(membership => membership.Organization.Name)
                .Select(membership => new OrganizationListItem(
                    membership.OrganizationId,
                    membership.Organization.Name,
                    membership.Organization.Slug,
                    membership.Organization.Description,
                    membership.Role,
                    membership.Organization.CreatedAtUtc,
                    membership.Organization.UpdatedAtUtc,
                    membership.Organization.Memberships.Count()))
                .ToListAsync(cancellationToken);

        var portfolioMetrics = await GetPortfolioMetricsAsync(
            organizationsList.Select(organization => organization.OrganizationId),
            cancellationToken);

        var organizations = organizationsList
            .Select(organization =>
            {
                var metrics = portfolioMetrics.GetValueOrDefault(
                    organization.OrganizationId,
                    PortfolioMetrics.Empty);
                var role = organization.Role?.ToString() ?? "PlatformAdmin";
                var canEdit = isPlatformAdmin || organization.Role == OrganizationRole.Owner;
                var canManageMembers = isPlatformAdmin ||
                    organization.Role == OrganizationRole.Owner ||
                    organization.Role == OrganizationRole.Admin;
                var canManageFinancialEntries = isPlatformAdmin ||
                    organization.Role == OrganizationRole.Owner ||
                    organization.Role == OrganizationRole.Admin;

                return new OrganizationResponse(
                    organization.OrganizationId,
                    organization.Name,
                    organization.Slug,
                    organization.Description,
                    role,
                    organization.CreatedAtUtc,
                    organization.UpdatedAtUtc,
                    organization.MembersCount,
                    metrics.EntriesCount,
                    metrics.TotalIncome,
                    metrics.TotalExpenses,
                    metrics.NetCashflow,
                    canEdit,
                    canEdit,
                    canManageMembers,
                    canManageFinancialEntries);
            })
            .ToList();

        return Ok(organizations);
    }

    [HttpGet("{organizationId:guid}")]
    public async Task<ActionResult<OrganizationResponse>> GetOrganization(
        Guid organizationId,
        CancellationToken cancellationToken)
    {
        var currentMembership = await GetCurrentMembershipAsync(organizationId, cancellationToken);

        if (!User.IsPlatformAdmin() && currentMembership is null)
        {
            return Forbid();
        }

        var organization = await dbContext.Organizations
            .AsNoTracking()
            .SingleOrDefaultAsync(entry => entry.Id == organizationId, cancellationToken);

        if (organization is null)
        {
            return NotFound();
        }

        var membersCount = await dbContext.OrganizationMemberships.CountAsync(
            membership => membership.OrganizationId == organizationId,
            cancellationToken);
        var portfolioMetrics = await GetPortfolioMetricsAsync([organizationId], cancellationToken);

        var role = User.IsPlatformAdmin()
            ? currentMembership?.Role.ToString() ?? "PlatformAdmin"
            : currentMembership!.Role.ToString();

        return Ok(ToOrganizationResponse(
            organization,
            role,
            membersCount,
            currentMembership,
            portfolioMetrics.GetValueOrDefault(organizationId, PortfolioMetrics.Empty)));
    }

    [HttpPost]
    public async Task<ActionResult<OrganizationResponse>> CreateOrganization(
        CreateOrganizationRequest request,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
        {
            return BadRequest(new { message = "Informe o nome da carteira." });
        }

        var organization = new Organization
        {
            Name = request.Name.Trim(),
            Description = CleanDescription(request.Description),
            Slug = await GenerateUniqueSlugAsync(request.Name, null, cancellationToken)
        };

        var membership = new OrganizationMembership
        {
            Organization = organization,
            UserAccountId = User.GetRequiredUserId(),
            Role = OrganizationRole.Owner
        };

        dbContext.Organizations.Add(organization);
        dbContext.OrganizationMemberships.Add(membership);

        await dbContext.SaveChangesAsync(cancellationToken);

        var response = new OrganizationResponse(
            organization.Id,
            organization.Name,
            organization.Slug,
            organization.Description,
            membership.Role.ToString(),
            organization.CreatedAtUtc,
            organization.UpdatedAtUtc,
            1,
            0,
            0m,
            0m,
            0m,
            true,
            true,
            true,
            true);

        return Created($"/api/portfolios/{organization.Id}", response);
    }

    [HttpPut("{organizationId:guid}")]
    public async Task<ActionResult<OrganizationResponse>> UpdateOrganization(
        Guid organizationId,
        UpdateOrganizationRequest request,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
        {
            return BadRequest(new { message = "Informe o nome da carteira." });
        }

        var currentMembership = await GetCurrentMembershipAsync(organizationId, cancellationToken);

        if (!User.IsPlatformAdmin() && currentMembership?.Role != OrganizationRole.Owner)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Voce nao tem permissao para editar esta carteira." });
        }

        var organization = await dbContext.Organizations.SingleOrDefaultAsync(
            entry => entry.Id == organizationId,
            cancellationToken);

        if (organization is null)
        {
            return NotFound(new { message = "Carteira nao encontrada." });
        }

        organization.Name = request.Name.Trim();
        organization.Description = CleanDescription(request.Description);
        organization.Slug = await GenerateUniqueSlugAsync(request.Name, organizationId, cancellationToken);
        organization.UpdatedAtUtc = DateTime.UtcNow;

        await dbContext.SaveChangesAsync(cancellationToken);

        var membersCount = await dbContext.OrganizationMemberships.CountAsync(
            membership => membership.OrganizationId == organizationId,
            cancellationToken);
        var portfolioMetrics = await GetPortfolioMetricsAsync([organizationId], cancellationToken);

        var role = User.IsPlatformAdmin()
            ? currentMembership?.Role.ToString() ?? "PlatformAdmin"
            : currentMembership!.Role.ToString();

        return Ok(ToOrganizationResponse(
            organization,
            role,
            membersCount,
            currentMembership,
            portfolioMetrics.GetValueOrDefault(organizationId, PortfolioMetrics.Empty)));
    }

    [HttpDelete("{organizationId:guid}")]
    public async Task<IActionResult> DeleteOrganization(Guid organizationId, CancellationToken cancellationToken)
    {
        var currentMembership = await GetCurrentMembershipAsync(organizationId, cancellationToken);

        if (!User.IsPlatformAdmin() && currentMembership?.Role != OrganizationRole.Owner)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Voce nao tem permissao para excluir esta carteira." });
        }

        var organization = await dbContext.Organizations.SingleOrDefaultAsync(
            entry => entry.Id == organizationId,
            cancellationToken);

        if (organization is null)
        {
            return NotFound(new { message = "Carteira nao encontrada." });
        }

        dbContext.Organizations.Remove(organization);
        await dbContext.SaveChangesAsync(cancellationToken);

        return NoContent();
    }

    [HttpGet("{organizationId:guid}/members")]
    public async Task<ActionResult<IReadOnlyList<OrganizationMemberResponse>>> GetMembers(
        Guid organizationId,
        CancellationToken cancellationToken)
    {
        var hasAccess = await HasOrganizationAccessAsync(organizationId, cancellationToken);

        if (!hasAccess)
        {
            return Forbid();
        }

        var currentUserId = User.GetRequiredUserId();
        var members = await dbContext.OrganizationMemberships
            .AsNoTracking()
            .Where(membership => membership.OrganizationId == organizationId)
            .OrderBy(membership => membership.UserAccount.FullName)
            .Select(membership => new OrganizationMemberResponse(
                membership.UserAccountId,
                membership.UserAccount.FullName,
                membership.UserAccount.Email,
                membership.Role.ToString(),
                membership.UserAccount.IsPlatformAdmin,
                membership.UserAccountId == currentUserId))
            .ToListAsync(cancellationToken);

        return Ok(members);
    }

    [HttpPost("{organizationId:guid}/members")]
    public async Task<ActionResult<OrganizationMemberResponse>> AddMember(
        Guid organizationId,
        AddOrganizationMemberRequest request,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Email))
        {
            return BadRequest(new { message = "Informe o email do membro." });
        }

        if (!IsValidEmail(request.Email))
        {
            return BadRequest(new { message = "Digite um email valido." });
        }

        var currentUserId = User.GetRequiredUserId();
        var organizationExists = await dbContext.Organizations.AnyAsync(
            organization => organization.Id == organizationId,
            cancellationToken);

        if (!organizationExists)
        {
            return NotFound(new { message = "Carteira nao encontrada." });
        }

        var currentMembership = await GetCurrentMembershipAsync(organizationId, cancellationToken);

        if (!CanManageMembers(currentMembership))
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Voce nao tem permissao para gerenciar membros nesta carteira." });
        }

        if (!User.IsPlatformAdmin() &&
            request.Role == OrganizationRole.Owner &&
            currentMembership?.Role != OrganizationRole.Owner)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Apenas owners podem definir outro owner." });
        }

        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var user = await dbContext.Users.SingleOrDefaultAsync(entry => entry.Email == normalizedEmail, cancellationToken);

        if (user is null)
        {
            return NotFound(new { message = "Esse usuario precisa criar uma conta antes de ser adicionado a esta carteira." });
        }

        var existingMembership = await dbContext.OrganizationMemberships
            .AsNoTracking()
            .SingleOrDefaultAsync(
                membership => membership.OrganizationId == organizationId && membership.UserAccountId == user.Id,
                cancellationToken);

        if (existingMembership is not null)
        {
            return Conflict(new { message = "Este usuario ja faz parte desta carteira." });
        }

        var membership = new OrganizationMembership
        {
            OrganizationId = organizationId,
            UserAccountId = user.Id,
            Role = request.Role
        };

        dbContext.OrganizationMemberships.Add(membership);
        await dbContext.SaveChangesAsync(cancellationToken);

        return Ok(new OrganizationMemberResponse(
            user.Id,
            user.FullName,
            user.Email,
            membership.Role.ToString(),
            user.IsPlatformAdmin,
            user.Id == currentUserId));
    }

    [HttpPut("{organizationId:guid}/members/{userId:guid}")]
    public async Task<ActionResult<OrganizationMemberResponse>> UpdateMemberRole(
        Guid organizationId,
        Guid userId,
        UpdateOrganizationMemberRequest request,
        CancellationToken cancellationToken)
    {
        var currentMembership = await GetCurrentMembershipAsync(organizationId, cancellationToken);

        if (!CanManageMembers(currentMembership))
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Voce nao tem permissao para alterar permissoes nesta carteira." });
        }

        var targetMembership = await dbContext.OrganizationMemberships
            .Include(membership => membership.UserAccount)
            .SingleOrDefaultAsync(
                membership => membership.OrganizationId == organizationId && membership.UserAccountId == userId,
                cancellationToken);

        if (targetMembership is null)
        {
            return NotFound(new { message = "Membro nao encontrado nesta carteira." });
        }

        if (!User.IsPlatformAdmin())
        {
            if (currentMembership?.Role == OrganizationRole.Admin && targetMembership.Role == OrganizationRole.Owner)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { message = "Admins nao podem alterar o papel de um owner." });
            }

            if (request.Role == OrganizationRole.Owner && currentMembership?.Role != OrganizationRole.Owner)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { message = "Apenas owners podem definir outro owner." });
            }
        }

        if (targetMembership.Role == OrganizationRole.Owner &&
            request.Role != OrganizationRole.Owner &&
            await IsLastOwnerAsync(organizationId, userId, cancellationToken))
        {
            return BadRequest(new { message = "O ultimo owner nao pode perder esse papel. Defina outro owner antes." });
        }

        targetMembership.Role = request.Role;
        await dbContext.SaveChangesAsync(cancellationToken);

        return Ok(new OrganizationMemberResponse(
            targetMembership.UserAccountId,
            targetMembership.UserAccount.FullName,
            targetMembership.UserAccount.Email,
            targetMembership.Role.ToString(),
            targetMembership.UserAccount.IsPlatformAdmin,
            targetMembership.UserAccountId == User.GetRequiredUserId()));
    }

    [HttpDelete("{organizationId:guid}/members/{userId:guid}")]
    public async Task<IActionResult> RemoveMember(Guid organizationId, Guid userId, CancellationToken cancellationToken)
    {
        var currentUserId = User.GetRequiredUserId();
        var currentMembership = await GetCurrentMembershipAsync(organizationId, cancellationToken);
        var isSelfRemoval = currentUserId == userId;

        if (!isSelfRemoval && !CanManageMembers(currentMembership) && !User.IsPlatformAdmin())
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Voce nao tem permissao para remover membros desta carteira." });
        }

        var targetMembership = await dbContext.OrganizationMemberships.SingleOrDefaultAsync(
            membership => membership.OrganizationId == organizationId && membership.UserAccountId == userId,
            cancellationToken);

        if (targetMembership is null)
        {
            return NotFound(new { message = "Membro nao encontrado nesta carteira." });
        }

        if (!User.IsPlatformAdmin() &&
            !isSelfRemoval &&
            currentMembership?.Role == OrganizationRole.Admin &&
            targetMembership.Role == OrganizationRole.Owner)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Admins nao podem remover um owner da carteira." });
        }

        if (targetMembership.Role == OrganizationRole.Owner &&
            await IsLastOwnerAsync(organizationId, userId, cancellationToken))
        {
            return BadRequest(new { message = "O ultimo owner nao pode ser removido da carteira." });
        }

        dbContext.OrganizationMemberships.Remove(targetMembership);
        await dbContext.SaveChangesAsync(cancellationToken);

        return NoContent();
    }

    private async Task<bool> HasOrganizationAccessAsync(Guid organizationId, CancellationToken cancellationToken)
    {
        if (User.IsPlatformAdmin())
        {
            return await dbContext.Organizations.AnyAsync(organization => organization.Id == organizationId, cancellationToken);
        }

        var userId = User.GetRequiredUserId();

        return await dbContext.OrganizationMemberships.AnyAsync(
            membership => membership.OrganizationId == organizationId && membership.UserAccountId == userId,
            cancellationToken);
    }

    private async Task<OrganizationMembership?> GetCurrentMembershipAsync(Guid organizationId, CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();

        return await dbContext.OrganizationMemberships
            .AsNoTracking()
            .SingleOrDefaultAsync(
                membership => membership.OrganizationId == organizationId && membership.UserAccountId == userId,
                cancellationToken);
    }

    private bool CanManageMembers(OrganizationMembership? currentMembership)
    {
        return User.IsPlatformAdmin() ||
            currentMembership?.Role is OrganizationRole.Owner or OrganizationRole.Admin;
    }

    private async Task<bool> IsLastOwnerAsync(Guid organizationId, Guid userId, CancellationToken cancellationToken)
    {
        var ownersCount = await dbContext.OrganizationMemberships.CountAsync(
            membership => membership.OrganizationId == organizationId && membership.Role == OrganizationRole.Owner,
            cancellationToken);

        if (ownersCount > 1)
        {
            return false;
        }

        return await dbContext.OrganizationMemberships.AnyAsync(
            membership => membership.OrganizationId == organizationId &&
                membership.UserAccountId == userId &&
                membership.Role == OrganizationRole.Owner,
            cancellationToken);
    }

    private OrganizationResponse ToOrganizationResponse(
        Organization organization,
        string role,
        int membersCount,
        OrganizationMembership? currentMembership,
        PortfolioMetrics portfolioMetrics)
    {
        var canEdit = User.IsPlatformAdmin() || currentMembership?.Role == OrganizationRole.Owner;
        var canManageMembers = User.IsPlatformAdmin() || currentMembership?.Role is OrganizationRole.Owner or OrganizationRole.Admin;
        var canManageFinancialEntries = User.IsPlatformAdmin() || currentMembership?.Role is OrganizationRole.Owner or OrganizationRole.Admin;

        return new OrganizationResponse(
            organization.Id,
            organization.Name,
            organization.Slug,
            organization.Description,
            role,
            organization.CreatedAtUtc,
            organization.UpdatedAtUtc,
            membersCount,
            portfolioMetrics.EntriesCount,
            portfolioMetrics.TotalIncome,
            portfolioMetrics.TotalExpenses,
            portfolioMetrics.NetCashflow,
            canEdit,
            canEdit,
            canManageMembers,
            canManageFinancialEntries);
    }

    private static string? CleanDescription(string? value)
    {
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }

    private static bool IsValidEmail(string value)
    {
        return MailAddress.TryCreate(value.Trim(), out _);
    }

    private async Task<string> GenerateUniqueSlugAsync(string name, Guid? organizationId, CancellationToken cancellationToken)
    {
        var baseSlug = SlugGenerator.Generate(name);
        var slug = baseSlug;
        var suffix = 2;

        while (await dbContext.Organizations.AnyAsync(
            organization => organization.Slug == slug && organization.Id != organizationId,
            cancellationToken))
        {
            slug = $"{baseSlug}-{suffix}";
            suffix++;
        }

        return slug;
    }

    private async Task<Dictionary<Guid, PortfolioMetrics>> GetPortfolioMetricsAsync(
        IEnumerable<Guid> organizationIds,
        CancellationToken cancellationToken)
    {
        var ids = organizationIds
            .Distinct()
            .ToArray();

        if (ids.Length == 0)
        {
            return [];
        }

        var metrics = await dbContext.FinancialEntries
            .AsNoTracking()
            .Where(entry => ids.Contains(entry.OrganizationId))
            .GroupBy(entry => entry.OrganizationId)
            .Select(group => new PortfolioMetricsRow(
                group.Key,
                group.Count(),
                group.Where(entry => entry.Type == FinancialEntryType.Income)
                    .Sum(entry => (decimal?)entry.Amount) ?? 0m,
                group.Where(entry => entry.Type == FinancialEntryType.Expense)
                    .Sum(entry => (decimal?)entry.Amount) ?? 0m))
            .ToListAsync(cancellationToken);

        return metrics.ToDictionary(
            item => item.OrganizationId,
            item => new PortfolioMetrics(
                item.EntriesCount,
                item.TotalIncome,
                item.TotalExpenses,
                item.TotalIncome - item.TotalExpenses));
    }

    private sealed record OrganizationListItem(
        Guid OrganizationId,
        string Name,
        string Slug,
        string? Description,
        OrganizationRole? Role,
        DateTime CreatedAtUtc,
        DateTime UpdatedAtUtc,
        int MembersCount);

    private sealed record PortfolioMetricsRow(
        Guid OrganizationId,
        int EntriesCount,
        decimal TotalIncome,
        decimal TotalExpenses);

    private readonly record struct PortfolioMetrics(
        int EntriesCount,
        decimal TotalIncome,
        decimal TotalExpenses,
        decimal NetCashflow)
    {
        public static PortfolioMetrics Empty => new(0, 0m, 0m, 0m);
    }
}
