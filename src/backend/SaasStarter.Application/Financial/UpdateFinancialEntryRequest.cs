using SaasStarter.Domain.Enums;

namespace SaasStarter.Application.Financial;

public sealed class UpdateFinancialEntryRequest
{
    public string Description { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string? Counterparty { get; set; }
    public string? Notes { get; set; }
    public decimal Amount { get; set; }
    public FinancialEntryType Type { get; set; } = FinancialEntryType.Expense;
    public DateTime OccurredOnUtc { get; set; } = DateTime.UtcNow;
}
