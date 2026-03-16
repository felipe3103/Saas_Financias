namespace SaasStarter.Application.Organizations;

public sealed class CreateOrganizationRequest
{
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
}
