using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using SaasStarter.Application.Auth;
using SaasStarter.Infrastructure.Auth;
using SaasStarter.Infrastructure.Persistence;

namespace SaasStarter.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        var provider = configuration["Persistence:Provider"]?.Trim().ToLowerInvariant() ?? "sqlite";
        var postgresConnectionString = configuration.GetConnectionString("DefaultConnection")
            ?? "Host=localhost;Port=5432;Database=saasstarter;Username=postgres;Password=postgres";
        var sqlitePath = configuration["Persistence:SqlitePath"] ?? Path.Combine("App_Data", "saasstarter.db");

        if (!Path.IsPathRooted(sqlitePath))
        {
            sqlitePath = Path.Combine(Directory.GetCurrentDirectory(), sqlitePath);
        }

        var sqliteDirectory = Path.GetDirectoryName(sqlitePath);

        if (!string.IsNullOrWhiteSpace(sqliteDirectory))
        {
            Directory.CreateDirectory(sqliteDirectory);
        }

        services.Configure<JwtOptions>(configuration.GetSection(JwtOptions.SectionName));

        services.AddDbContext<AppDbContext>(options =>
        {
            if (provider == "postgres")
            {
                options.UseNpgsql(postgresConnectionString);
                return;
            }

            options.UseSqlite($"Data Source={sqlitePath}");
        });

        services.AddScoped<IJwtTokenService, JwtTokenService>();

        return services;
    }
}
