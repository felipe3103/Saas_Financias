namespace SaasStarter.Application.Financial;

public sealed record FinancialEntryResponse(
    Guid Id,
    string Description,
    string Category,
    string? Counterparty,
    string? Notes,
    decimal Amount,
    string Type,
    DateTime OccurredOnUtc,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc);
