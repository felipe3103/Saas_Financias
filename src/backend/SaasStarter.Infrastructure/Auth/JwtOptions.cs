namespace SaasStarter.Infrastructure.Auth;

public sealed class JwtOptions
{
    public const string SectionName = "Jwt";

    public string Issuer { get; set; } = "Financia.Api";
    public string Audience { get; set; } = "Financia.Frontend";
    public string SecretKey { get; set; } = "<CHANGE_THIS_SECRET_IN_PRODUCTION>";
    public int ExpiryHours { get; set; } = 8;
}
