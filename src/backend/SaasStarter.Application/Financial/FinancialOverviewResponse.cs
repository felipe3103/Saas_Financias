namespace SaasStarter.Application.Financial;

public sealed record FinancialOverviewResponse(
    decimal TotalIncome,
    decimal TotalExpenses,
    decimal NetCashflow,
    decimal BalanceProjection,
    int EntriesCount,
    int IncomeCount,
    int ExpenseCount,
    DateTime UpdatedAtUtc);
