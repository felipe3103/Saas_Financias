namespace SaasStarter.Application.Organizations;

public sealed record OrganizationResponse(
    Guid Id,
    string Name,
    string Slug,
    string? Description,
    string Role,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc,
    int MembersCount,
    int EntriesCount,
    decimal TotalIncome,
    decimal TotalExpenses,
    decimal NetCashflow,
    bool CanEdit,
    bool CanDelete,
    bool CanManageMembers,
    bool CanManageFinancialEntries);
