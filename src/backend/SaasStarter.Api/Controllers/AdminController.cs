using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SaasStarter.Application.Admin;
using SaasStarter.Infrastructure.Persistence;

namespace SaasStarter.Api.Controllers;

[ApiController]
[Authorize(Policy = "PlatformAdmin")]
[Route("api/admin")]
public sealed class AdminController(AppDbContext dbContext) : ControllerBase
{
    [HttpGet("overview")]
    public async Task<ActionResult<AdminOverviewResponse>> GetOverview(CancellationToken cancellationToken)
    {
        var totalIncome = await dbContext.FinancialEntries
            .Where(entry => entry.Type == Domain.Enums.FinancialEntryType.Income)
            .SumAsync(entry => (decimal?)entry.Amount, cancellationToken) ?? 0m;

        var totalExpenses = await dbContext.FinancialEntries
            .Where(entry => entry.Type == Domain.Enums.FinancialEntryType.Expense)
            .SumAsync(entry => (decimal?)entry.Amount, cancellationToken) ?? 0m;

        var response = new AdminOverviewResponse(
            TotalUsers: await dbContext.Users.CountAsync(cancellationToken),
            TotalOrganizations: await dbContext.Organizations.CountAsync(cancellationToken),
            TotalMemberships: await dbContext.OrganizationMemberships.CountAsync(cancellationToken),
            TotalFinancialEntries: await dbContext.FinancialEntries.CountAsync(cancellationToken),
            TotalIncome: totalIncome,
            TotalExpenses: totalExpenses,
            NetCashflow: totalIncome - totalExpenses);

        return Ok(response);
    }

    [HttpGet("users")]
    public async Task<ActionResult<IReadOnlyList<UserListItem>>> GetUsers(CancellationToken cancellationToken)
    {
        var users = await dbContext.Users
            .AsNoTracking()
            .OrderByDescending(user => user.CreatedAtUtc)
            .Select(user => new UserListItem(
                user.Id,
                user.FullName,
                user.Email,
                user.IsPlatformAdmin,
                user.CreatedAtUtc,
                user.Memberships.Count))
            .ToListAsync(cancellationToken);

        return Ok(users);
    }
}
