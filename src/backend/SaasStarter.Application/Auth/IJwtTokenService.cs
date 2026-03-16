using SaasStarter.Domain.Entities;

namespace SaasStarter.Application.Auth;

public interface IJwtTokenService
{
    string GenerateToken(UserAccount user);
}
