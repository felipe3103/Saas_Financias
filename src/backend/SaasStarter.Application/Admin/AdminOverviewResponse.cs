namespace SaasStarter.Application.Admin;

public sealed record AdminOverviewResponse(
    int TotalUsers,
    int TotalOrganizations,
    int TotalMemberships,
    int TotalFinancialEntries,
    decimal TotalIncome,
    decimal TotalExpenses,
    decimal NetCashflow);
