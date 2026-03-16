using SaasStarter.Application.Common;

namespace SaasStarter.Application.Auth;

public sealed record AuthResponse(string Token, AuthenticatedUser User);
