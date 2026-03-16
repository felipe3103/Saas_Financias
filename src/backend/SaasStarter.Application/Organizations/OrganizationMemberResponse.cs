namespace SaasStarter.Application.Organizations;

public sealed record OrganizationMemberResponse(
    Guid Id,
    string FullName,
    string Email,
    string Role,
    bool IsPlatformAdmin,
    bool IsCurrentUser);
