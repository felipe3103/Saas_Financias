using SaasStarter.Domain.Enums;

namespace SaasStarter.Application.Organizations;

public sealed class UpdateOrganizationMemberRequest
{
    public OrganizationRole Role { get; set; } = OrganizationRole.Member;
}
