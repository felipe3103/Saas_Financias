using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using SaasStarter.Application.Common;
using SaasStarter.Domain.Entities;
using SaasStarter.Domain.Enums;

namespace SaasStarter.Infrastructure.Persistence;

public static class DatabaseInitializer
{
    public static async Task InitializeAsync(IServiceProvider services, CancellationToken cancellationToken = default)
    {
        await using var scope = services.CreateAsyncScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var configuration = scope.ServiceProvider.GetRequiredService<IConfiguration>();

        await dbContext.Database.EnsureCreatedAsync(cancellationToken);
        await EnsureLegacySchemaUpgradedAsync(dbContext, cancellationToken);

        var seedSection = configuration.GetSection("Seed");

        if (!seedSection.GetValue("Enabled", false) || await dbContext.Users.AnyAsync(cancellationToken))
        {
            return;
        }

        var adminFullName = seedSection["AdminFullName"] ?? "Demo Admin";
        var adminEmail = (seedSection["AdminEmail"] ?? "admin@financia.local").Trim().ToLowerInvariant();
        var adminPassword = seedSection["AdminPassword"] ?? "ChangeMe123!";
        var workspaceName = seedSection["WorkspaceName"] ?? "Financia Demo";

        var adminUser = new UserAccount
        {
            FullName = adminFullName,
            Email = adminEmail,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(adminPassword),
            IsPlatformAdmin = true
        };

        var organization = new Organization
        {
            Name = workspaceName,
            Slug = SlugGenerator.Generate(workspaceName)
        };

        var membership = new OrganizationMembership
        {
            UserAccount = adminUser,
            Organization = organization,
            Role = OrganizationRole.Owner
        };

        dbContext.Users.Add(adminUser);
        dbContext.Organizations.Add(organization);
        dbContext.OrganizationMemberships.Add(membership);

        await dbContext.SaveChangesAsync(cancellationToken);
    }

    private static async Task EnsureLegacySchemaUpgradedAsync(
        AppDbContext dbContext,
        CancellationToken cancellationToken)
    {
        if (dbContext.Database.IsSqlite())
        {
            await dbContext.Database.ExecuteSqlRawAsync(
                """
                CREATE TABLE IF NOT EXISTS financial_entries (
                    Id TEXT NOT NULL CONSTRAINT PK_financial_entries PRIMARY KEY,
                    OrganizationId TEXT NOT NULL,
                    Description TEXT NOT NULL,
                    Category TEXT NOT NULL,
                    Counterparty TEXT NULL,
                    Notes TEXT NULL,
                    Amount TEXT NOT NULL,
                    Type TEXT NOT NULL,
                    OccurredOnUtc TEXT NOT NULL,
                    CreatedAtUtc TEXT NOT NULL,
                    UpdatedAtUtc TEXT NOT NULL,
                    CONSTRAINT FK_financial_entries_organizations_OrganizationId
                        FOREIGN KEY (OrganizationId) REFERENCES organizations (Id) ON DELETE CASCADE
                );
                """,
                cancellationToken);

            await dbContext.Database.ExecuteSqlRawAsync(
                """
                CREATE INDEX IF NOT EXISTS IX_financial_entries_OrganizationId_OccurredOnUtc
                ON financial_entries (OrganizationId, OccurredOnUtc);
                """,
                cancellationToken);

            return;
        }

        if (dbContext.Database.IsNpgsql())
        {
            await dbContext.Database.ExecuteSqlRawAsync(
                """
                CREATE TABLE IF NOT EXISTS financial_entries (
                    "Id" uuid NOT NULL,
                    "OrganizationId" uuid NOT NULL,
                    "Description" character varying(220) NOT NULL,
                    "Category" character varying(120) NOT NULL,
                    "Counterparty" character varying(160),
                    "Notes" character varying(800),
                    "Amount" numeric(18,2) NOT NULL,
                    "Type" character varying(32) NOT NULL,
                    "OccurredOnUtc" timestamp with time zone NOT NULL,
                    "CreatedAtUtc" timestamp with time zone NOT NULL,
                    "UpdatedAtUtc" timestamp with time zone NOT NULL,
                    CONSTRAINT "PK_financial_entries" PRIMARY KEY ("Id"),
                    CONSTRAINT "FK_financial_entries_organizations_OrganizationId"
                        FOREIGN KEY ("OrganizationId") REFERENCES organizations ("Id") ON DELETE CASCADE
                );
                """,
                cancellationToken);

            await dbContext.Database.ExecuteSqlRawAsync(
                """
                CREATE INDEX IF NOT EXISTS "IX_financial_entries_OrganizationId_OccurredOnUtc"
                ON financial_entries ("OrganizationId", "OccurredOnUtc");
                """,
                cancellationToken);
        }
    }
}
