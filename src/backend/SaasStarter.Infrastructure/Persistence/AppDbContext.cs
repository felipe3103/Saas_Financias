using Microsoft.EntityFrameworkCore;
using SaasStarter.Domain.Entities;
using SaasStarter.Domain.Enums;

namespace SaasStarter.Infrastructure.Persistence;

public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<UserAccount> Users => Set<UserAccount>();
    public DbSet<Organization> Organizations => Set<Organization>();
    public DbSet<OrganizationMembership> OrganizationMemberships => Set<OrganizationMembership>();
    public DbSet<FinancialEntry> FinancialEntries => Set<FinancialEntry>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<UserAccount>(entity =>
        {
            entity.ToTable("users");
            entity.HasKey(user => user.Id);
            entity.Property(user => user.FullName).HasMaxLength(200).IsRequired();
            entity.Property(user => user.Email).HasMaxLength(320).IsRequired();
            entity.Property(user => user.PasswordHash).IsRequired();
            entity.HasIndex(user => user.Email).IsUnique();
        });

        modelBuilder.Entity<Organization>(entity =>
        {
            entity.ToTable("organizations");
            entity.HasKey(organization => organization.Id);
            entity.Property(organization => organization.Name).HasMaxLength(200).IsRequired();
            entity.Property(organization => organization.Slug).HasMaxLength(160).IsRequired();
            entity.Property(organization => organization.Description).HasMaxLength(600);
            entity.HasIndex(organization => organization.Slug).IsUnique();
        });

        modelBuilder.Entity<OrganizationMembership>(entity =>
        {
            entity.ToTable("organization_memberships");
            entity.HasKey(membership => membership.Id);
            entity.Property(membership => membership.Role)
                .HasConversion<string>()
                .HasMaxLength(32);
            entity.HasIndex(membership => new { membership.UserAccountId, membership.OrganizationId }).IsUnique();

            entity.HasOne(membership => membership.UserAccount)
                .WithMany(user => user.Memberships)
                .HasForeignKey(membership => membership.UserAccountId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(membership => membership.Organization)
                .WithMany(organization => organization.Memberships)
                .HasForeignKey(membership => membership.OrganizationId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<FinancialEntry>(entity =>
        {
            entity.ToTable("financial_entries");
            entity.HasKey(entry => entry.Id);
            entity.Property(entry => entry.Description).HasMaxLength(220).IsRequired();
            entity.Property(entry => entry.Category).HasMaxLength(120).IsRequired();
            entity.Property(entry => entry.Counterparty).HasMaxLength(160);
            entity.Property(entry => entry.Notes).HasMaxLength(800);
            entity.Property(entry => entry.Amount).HasPrecision(18, 2);
            entity.Property(entry => entry.Type)
                .HasConversion<string>()
                .HasMaxLength(32);
            entity.HasIndex(entry => new { entry.OrganizationId, entry.OccurredOnUtc });

            entity.HasOne(entry => entry.Organization)
                .WithMany(organization => organization.FinancialEntries)
                .HasForeignKey(entry => entry.OrganizationId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        base.OnModelCreating(modelBuilder);
    }
}
