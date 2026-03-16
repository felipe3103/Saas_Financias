using SaasStarter.Domain.Enums;

namespace SaasStarter.Domain.Entities;

public sealed class OrganizationMembership
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserAccountId { get; set; }
    public Guid OrganizationId { get; set; }
    public OrganizationRole Role { get; set; } = OrganizationRole.Member;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public UserAccount UserAccount { get; set; } = null!;
    public Organization Organization { get; set; } = null!;
}
