namespace SaasStarter.Application.Common;

public sealed record AuthenticatedUser(
    Guid Id,
    string FullName,
    string Email,
    bool IsPlatformAdmin);
