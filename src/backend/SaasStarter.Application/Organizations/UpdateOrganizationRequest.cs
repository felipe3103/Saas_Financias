namespace SaasStarter.Application.Organizations;

public sealed class UpdateOrganizationRequest
{
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
}
