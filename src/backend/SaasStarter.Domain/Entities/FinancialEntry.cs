using SaasStarter.Domain.Enums;

namespace SaasStarter.Domain.Entities;

public sealed class FinancialEntry
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid OrganizationId { get; set; }
    public string Description { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string? Counterparty { get; set; }
    public string? Notes { get; set; }
    public decimal Amount { get; set; }
    public FinancialEntryType Type { get; set; } = FinancialEntryType.Expense;
    public DateTime OccurredOnUtc { get; set; } = DateTime.UtcNow;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
    public Organization Organization { get; set; } = null!;
}
