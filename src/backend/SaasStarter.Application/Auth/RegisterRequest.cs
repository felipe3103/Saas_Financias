namespace SaasStarter.Application.Auth;

public sealed class RegisterRequest
{
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public string? PortfolioName { get; set; }
    public string? WorkspaceName { get; set; }
}
