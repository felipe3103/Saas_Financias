using System.Security.Claims;
using SaasStarter.Application.Common;

namespace SaasStarter.Api.Extensions;

public static class ClaimsPrincipalExtensions
{
    public static Guid GetRequiredUserId(this ClaimsPrincipal principal)
    {
        var rawValue = principal.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? throw new UnauthorizedAccessException("User identifier claim is missing.");

        return Guid.TryParse(rawValue, out var userId)
            ? userId
            : throw new UnauthorizedAccessException("User identifier claim is invalid.");
    }

    public static bool IsPlatformAdmin(this ClaimsPrincipal principal)
    {
        return bool.TryParse(principal.FindFirstValue(AppClaimTypes.PlatformAdmin), out var isPlatformAdmin)
            && isPlatformAdmin;
    }

    public static AuthenticatedUser ToAuthenticatedUser(this ClaimsPrincipal principal)
    {
        return new AuthenticatedUser(
            principal.GetRequiredUserId(),
            principal.FindFirstValue(ClaimTypes.Name) ?? string.Empty,
            principal.FindFirstValue(ClaimTypes.Email) ?? string.Empty,
            principal.IsPlatformAdmin());
    }
}
