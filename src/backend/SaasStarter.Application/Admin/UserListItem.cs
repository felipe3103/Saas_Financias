namespace SaasStarter.Application.Admin;

public sealed record UserListItem(
    Guid Id,
    string FullName,
    string Email,
    bool IsPlatformAdmin,
    DateTime CreatedAtUtc,
    int OrganizationsCount);
