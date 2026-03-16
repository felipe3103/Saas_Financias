using System.Net.Mail;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SaasStarter.Api.Extensions;
using SaasStarter.Application.Auth;
using SaasStarter.Application.Common;
using SaasStarter.Domain.Entities;
using SaasStarter.Domain.Enums;
using SaasStarter.Infrastructure.Persistence;

namespace SaasStarter.Api.Controllers;

[ApiController]
[Route("api/auth")]
public sealed class AuthController(AppDbContext dbContext, IJwtTokenService jwtTokenService) : ControllerBase
{
    [HttpPost("register")]
    public async Task<ActionResult<AuthResponse>> Register(RegisterRequest request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.FullName))
        {
            return BadRequest(new { message = "Informe seu nome." });
        }

        if (string.IsNullOrWhiteSpace(request.Email))
        {
            return BadRequest(new { message = "Informe seu email." });
        }

        if (!IsValidEmail(request.Email))
        {
            return BadRequest(new { message = "Digite um email valido." });
        }

        if (string.IsNullOrWhiteSpace(request.Password))
        {
            return BadRequest(new { message = "Informe uma senha." });
        }

        if (request.Password.Trim().Length < 8)
        {
            return BadRequest(new { message = "A senha precisa ter pelo menos 8 caracteres." });
        }

        var normalizedEmail = request.Email.Trim().ToLowerInvariant();

        if (await dbContext.Users.AnyAsync(user => user.Email == normalizedEmail, cancellationToken))
        {
            return Conflict(new { message = "Este email ja esta cadastrado." });
        }

        var isFirstUser = !await dbContext.Users.AnyAsync(cancellationToken);
        var user = new UserAccount
        {
            FullName = request.FullName.Trim(),
            Email = normalizedEmail,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password),
            IsPlatformAdmin = isFirstUser
        };

        var portfolioName = !string.IsNullOrWhiteSpace(request.PortfolioName)
            ? request.PortfolioName.Trim()
            : !string.IsNullOrWhiteSpace(request.WorkspaceName)
                ? request.WorkspaceName.Trim()
                : $"Carteira {request.FullName.Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault() ?? "Principal"}";

        var organization = new Organization
        {
            Name = portfolioName,
            Slug = await GenerateUniqueSlugAsync(portfolioName, cancellationToken)
        };

        var membership = new OrganizationMembership
        {
            UserAccount = user,
            Organization = organization,
            Role = OrganizationRole.Owner
        };

        dbContext.Users.Add(user);
        dbContext.Organizations.Add(organization);
        dbContext.OrganizationMemberships.Add(membership);

        await dbContext.SaveChangesAsync(cancellationToken);

        var response = new AuthResponse(
            jwtTokenService.GenerateToken(user),
            new AuthenticatedUser(user.Id, user.FullName, user.Email, user.IsPlatformAdmin));

        return Created("/api/auth/me", response);
    }

    [HttpPost("login")]
    public async Task<ActionResult<AuthResponse>> Login(LoginRequest request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Email))
        {
            return BadRequest(new { message = "Informe seu email." });
        }

        if (!IsValidEmail(request.Email))
        {
            return BadRequest(new { message = "Digite um email valido." });
        }

        if (string.IsNullOrWhiteSpace(request.Password))
        {
            return BadRequest(new { message = "Informe sua senha." });
        }

        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var user = await dbContext.Users.SingleOrDefaultAsync(entry => entry.Email == normalizedEmail, cancellationToken);

        if (user is null)
        {
            return Unauthorized(new { message = "Email nao encontrado." });
        }

        if (!BCrypt.Net.BCrypt.Verify(request.Password, user.PasswordHash))
        {
            return Unauthorized(new { message = "Senha incorreta." });
        }

        return Ok(new AuthResponse(
            jwtTokenService.GenerateToken(user),
            new AuthenticatedUser(user.Id, user.FullName, user.Email, user.IsPlatformAdmin)));
    }

    [Authorize]
    [HttpGet("me")]
    public async Task<ActionResult<AuthenticatedUser>> Me(CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();

        var user = await dbContext.Users
            .AsNoTracking()
            .SingleOrDefaultAsync(entry => entry.Id == userId, cancellationToken);

        if (user is null)
        {
            return Unauthorized(new { message = "Usuario nao encontrado." });
        }

        return Ok(new AuthenticatedUser(user.Id, user.FullName, user.Email, user.IsPlatformAdmin));
    }

    private async Task<string> GenerateUniqueSlugAsync(string portfolioName, CancellationToken cancellationToken)
    {
        var baseSlug = SlugGenerator.Generate(portfolioName);
        var slug = baseSlug;
        var suffix = 2;

        while (await dbContext.Organizations.AnyAsync(organization => organization.Slug == slug, cancellationToken))
        {
            slug = $"{baseSlug}-{suffix}";
            suffix++;
        }

        return slug;
    }

    private static bool IsValidEmail(string value)
    {
        return MailAddress.TryCreate(value.Trim(), out _);
    }
}
