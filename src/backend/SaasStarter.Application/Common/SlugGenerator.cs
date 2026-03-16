using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace SaasStarter.Application.Common;

public static partial class SlugGenerator
{
    private static readonly Regex InvalidCharsRegex = InvalidChars();
    private static readonly Regex MultipleDashRegex = MultipleDashes();

    public static string Generate(string value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return $"workspace-{Guid.NewGuid():N}"[..18];
        }

        var normalized = value.Trim().ToLowerInvariant().Normalize(NormalizationForm.FormD);
        var builder = new StringBuilder();

        foreach (var character in normalized)
        {
            var category = CharUnicodeInfo.GetUnicodeCategory(character);

            if (category != UnicodeCategory.NonSpacingMark)
            {
                builder.Append(character);
            }
        }

        var slug = InvalidCharsRegex.Replace(builder.ToString(), "-");
        slug = MultipleDashRegex.Replace(slug, "-").Trim('-');

        return string.IsNullOrWhiteSpace(slug)
            ? $"workspace-{Guid.NewGuid():N}"[..18]
            : slug;
    }

    [GeneratedRegex("[^a-z0-9]+", RegexOptions.Compiled)]
    private static partial Regex InvalidChars();

    [GeneratedRegex("-{2,}", RegexOptions.Compiled)]
    private static partial Regex MultipleDashes();
}
