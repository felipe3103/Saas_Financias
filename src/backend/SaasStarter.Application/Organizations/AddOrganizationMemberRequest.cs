using SaasStarter.Domain.Enums;

namespace SaasStarter.Application.Organizations;

public sealed class AddOrganizationMemberRequest
{
    public string Email { get; set; } = string.Empty;
    public OrganizationRole Role { get; set; } = OrganizationRole.Member;
}
