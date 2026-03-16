using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SaasStarter.Api.Extensions;
using SaasStarter.Application.Financial;
using SaasStarter.Domain.Entities;
using SaasStarter.Domain.Enums;
using SaasStarter.Infrastructure.Persistence;

namespace SaasStarter.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/organizations/{organizationId:guid}/financial-entries")]
[Route("api/portfolios/{organizationId:guid}/entries")]
public sealed class FinancialEntriesController(AppDbContext dbContext) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<FinancialEntryResponse>>> GetEntries(
        Guid organizationId,
        CancellationToken cancellationToken)
    {
        if (!await HasOrganizationAccessAsync(organizationId, cancellationToken))
        {
            return Forbid();
        }

        var entries = await dbContext.FinancialEntries
            .AsNoTracking()
            .Where(entry => entry.OrganizationId == organizationId)
            .OrderByDescending(entry => entry.OccurredOnUtc)
            .ThenByDescending(entry => entry.CreatedAtUtc)
            .Select(entry => ToResponse(entry))
            .ToListAsync(cancellationToken);

        return Ok(entries);
    }

    [HttpGet("overview")]
    public async Task<ActionResult<FinancialOverviewResponse>> GetOverview(
        Guid organizationId,
        CancellationToken cancellationToken)
    {
        if (!await HasOrganizationAccessAsync(organizationId, cancellationToken))
        {
            return Forbid();
        }

        var entries = await dbContext.FinancialEntries
            .AsNoTracking()
            .Where(entry => entry.OrganizationId == organizationId)
            .ToListAsync(cancellationToken);

        var totalIncome = entries
            .Where(entry => entry.Type == FinancialEntryType.Income)
            .Sum(entry => entry.Amount);

        var totalExpenses = entries
            .Where(entry => entry.Type == FinancialEntryType.Expense)
            .Sum(entry => entry.Amount);

        var response = new FinancialOverviewResponse(
            TotalIncome: totalIncome,
            TotalExpenses: totalExpenses,
            NetCashflow: totalIncome - totalExpenses,
            BalanceProjection: totalIncome - totalExpenses,
            EntriesCount: entries.Count,
            IncomeCount: entries.Count(entry => entry.Type == FinancialEntryType.Income),
            ExpenseCount: entries.Count(entry => entry.Type == FinancialEntryType.Expense),
            UpdatedAtUtc: entries.OrderByDescending(entry => entry.UpdatedAtUtc)
                .Select(entry => entry.UpdatedAtUtc)
                .FirstOrDefault());

        return Ok(response);
    }

    [HttpPost]
    public async Task<ActionResult<FinancialEntryResponse>> CreateEntry(
        Guid organizationId,
        CreateFinancialEntryRequest request,
        CancellationToken cancellationToken)
    {
        if (!await OrganizationExistsAsync(organizationId, cancellationToken))
        {
            return NotFound(new { message = "Carteira nao encontrada." });
        }

        if (!await CanManageFinancialEntriesAsync(organizationId, cancellationToken))
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Voce nao tem permissao para criar lancamentos nesta carteira." });
        }

        var validationError = ValidateRequest(
            request.Description,
            request.Category,
            request.Amount,
            request.OccurredOnUtc);

        if (validationError is not null)
        {
            return BadRequest(new { message = validationError });
        }

        var entry = new FinancialEntry
        {
            OrganizationId = organizationId,
            Description = request.Description.Trim(),
            Category = request.Category.Trim(),
            Counterparty = CleanOptional(request.Counterparty),
            Notes = CleanOptional(request.Notes),
            Amount = decimal.Round(request.Amount, 2),
            Type = request.Type,
            OccurredOnUtc = request.OccurredOnUtc
        };

        dbContext.FinancialEntries.Add(entry);
        await dbContext.SaveChangesAsync(cancellationToken);

        return Created(
            $"/api/portfolios/{organizationId}/entries/{entry.Id}",
            ToResponse(entry));
    }

    [HttpPut("{entryId:guid}")]
    public async Task<ActionResult<FinancialEntryResponse>> UpdateEntry(
        Guid organizationId,
        Guid entryId,
        UpdateFinancialEntryRequest request,
        CancellationToken cancellationToken)
    {
        if (!await CanManageFinancialEntriesAsync(organizationId, cancellationToken))
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Voce nao tem permissao para editar lancamentos nesta carteira." });
        }

        var validationError = ValidateRequest(
            request.Description,
            request.Category,
            request.Amount,
            request.OccurredOnUtc);

        if (validationError is not null)
        {
            return BadRequest(new { message = validationError });
        }

        var entry = await dbContext.FinancialEntries.SingleOrDefaultAsync(
            current => current.OrganizationId == organizationId && current.Id == entryId,
            cancellationToken);

        if (entry is null)
        {
            return NotFound(new { message = "Lancamento nao encontrado." });
        }

        entry.Description = request.Description.Trim();
        entry.Category = request.Category.Trim();
        entry.Counterparty = CleanOptional(request.Counterparty);
        entry.Notes = CleanOptional(request.Notes);
        entry.Amount = decimal.Round(request.Amount, 2);
        entry.Type = request.Type;
        entry.OccurredOnUtc = request.OccurredOnUtc;
        entry.UpdatedAtUtc = DateTime.UtcNow;

        await dbContext.SaveChangesAsync(cancellationToken);

        return Ok(ToResponse(entry));
    }

    [HttpDelete("{entryId:guid}")]
    public async Task<IActionResult> DeleteEntry(
        Guid organizationId,
        Guid entryId,
        CancellationToken cancellationToken)
    {
        if (!await CanManageFinancialEntriesAsync(organizationId, cancellationToken))
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Voce nao tem permissao para excluir lancamentos nesta carteira." });
        }

        var entry = await dbContext.FinancialEntries.SingleOrDefaultAsync(
            current => current.OrganizationId == organizationId && current.Id == entryId,
            cancellationToken);

        if (entry is null)
        {
            return NotFound(new { message = "Lancamento nao encontrado." });
        }

        dbContext.FinancialEntries.Remove(entry);
        await dbContext.SaveChangesAsync(cancellationToken);

        return NoContent();
    }

    private async Task<bool> HasOrganizationAccessAsync(Guid organizationId, CancellationToken cancellationToken)
    {
        if (User.IsPlatformAdmin())
        {
            return await dbContext.Organizations.AnyAsync(
                organization => organization.Id == organizationId,
                cancellationToken);
        }

        var userId = User.GetRequiredUserId();

        return await dbContext.OrganizationMemberships.AnyAsync(
            membership => membership.OrganizationId == organizationId && membership.UserAccountId == userId,
            cancellationToken);
    }

    private async Task<bool> CanManageFinancialEntriesAsync(Guid organizationId, CancellationToken cancellationToken)
    {
        if (User.IsPlatformAdmin())
        {
            return await OrganizationExistsAsync(organizationId, cancellationToken);
        }

        var userId = User.GetRequiredUserId();

        var membership = await dbContext.OrganizationMemberships
            .AsNoTracking()
            .SingleOrDefaultAsync(
                current => current.OrganizationId == organizationId && current.UserAccountId == userId,
                cancellationToken);

        return membership?.Role is OrganizationRole.Owner or OrganizationRole.Admin;
    }

    private Task<bool> OrganizationExistsAsync(Guid organizationId, CancellationToken cancellationToken)
    {
        return dbContext.Organizations.AnyAsync(
            organization => organization.Id == organizationId,
            cancellationToken);
    }

    private static string? ValidateRequest(string description, string category, decimal amount, DateTime occurredOnUtc)
    {
        if (string.IsNullOrWhiteSpace(description))
        {
            return "Informe a descricao do lancamento.";
        }

        if (string.IsNullOrWhiteSpace(category))
        {
            return "Informe a categoria.";
        }

        if (amount == 0)
        {
            return "Informe o valor.";
        }

        if (amount <= 0)
        {
            return "O valor precisa ser maior que zero.";
        }

        if (occurredOnUtc == default)
        {
            return "Informe a data do lancamento.";
        }

        return null;
    }

    private static string? CleanOptional(string? value)
    {
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }

    private static FinancialEntryResponse ToResponse(FinancialEntry entry)
    {
        return new FinancialEntryResponse(
            entry.Id,
            entry.Description,
            entry.Category,
            entry.Counterparty,
            entry.Notes,
            entry.Amount,
            entry.Type.ToString(),
            entry.OccurredOnUtc,
            entry.CreatedAtUtc,
            entry.UpdatedAtUtc);
    }
}
