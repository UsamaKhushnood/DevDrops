<?php

declare(strict_types=1);

namespace DevDrops\Humanize;

use DateTimeInterface;
use InvalidArgumentException;

/**
 * Human-readable formatting for the values every app ends up showing:
 * file sizes, durations, "5 minutes ago", ordinals, compact counts and
 * natural-language lists. Dependency-free — no Carbon, no intl extension —
 * so it drops into plain PHP or Laravel as-is.
 */
final class Humanize
{
    /**
     * Format a byte count: 1536 → "1.5 KB", 1048576 (binary) → "1 MiB".
     *
     * Decimal units (1000-based, KB/MB/…) by default, matching how disks
     * and most UIs label sizes. Pass $binary for 1024-based KiB/MiB/….
     * Trailing zeros are trimmed ("1 KB", not "1.00 KB").
     */
    public static function bytes(int|float $bytes, int $precision = 2, bool $binary = false): string
    {
        if ($precision < 0) {
            throw new InvalidArgumentException('Precision must be 0 or greater.');
        }
        if (!is_finite((float) $bytes)) {
            throw new InvalidArgumentException('Byte count must be finite.');
        }

        $units = $binary
            ? ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB', 'EiB']
            : ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB'];
        $base = $binary ? 1024 : 1000;

        $sign = $bytes < 0 ? '-' : '';
        $value = abs((float) $bytes);
        $unit = 0;
        while ($value >= $base && $unit < count($units) - 1) {
            $value /= $base;
            $unit++;
        }

        // Rounding can push 999.999 KB up to "1000 KB"; promote once more.
        if (round($value, $precision) >= $base && $unit < count($units) - 1) {
            $value /= $base;
            $unit++;
        }

        $formatted = $unit === 0
            ? (string) (int) round($value)
            : self::trimZeros(number_format($value, $precision, '.', ''));

        return $sign . $formatted . ' ' . $units[$unit];
    }

    /**
     * Format a duration in seconds: 8100 → "2h 15m",
     * or with $long: "2 hours 15 minutes".
     *
     * Shows at most the two largest non-zero units, so 90061 seconds is
     * "1d 1h", not a wall of text. Sub-second values round to whole
     * seconds; negative durations get a leading "-".
     */
    public static function duration(int|float $seconds, bool $long = false): string
    {
        if (!is_finite((float) $seconds)) {
            throw new InvalidArgumentException('Duration must be finite.');
        }

        $sign = $seconds < 0 ? '-' : '';
        $total = (int) round(abs((float) $seconds));

        $units = $long
            ? [[86400, 'day'], [3600, 'hour'], [60, 'minute'], [1, 'second']]
            : [[86400, 'd'], [3600, 'h'], [60, 'm'], [1, 's']];

        $parts = [];
        foreach ($units as [$size, $label]) {
            $amount = intdiv($total, $size);
            if ($amount === 0) {
                continue;
            }
            $total -= $amount * $size;
            $parts[] = $long
                ? $amount . ' ' . $label . ($amount === 1 ? '' : 's')
                : $amount . $label;
            if (count($parts) === 2) {
                break;
            }
        }

        return $sign . ($parts === [] ? ($long ? '0 seconds' : '0s') : implode(' ', $parts));
    }

    /**
     * Relative time like Carbon's diffForHumans(), without Carbon:
     * "just now", "5 minutes ago", "in 2 days", "1 year ago".
     *
     * Accepts a DateTimeInterface or a Unix timestamp for both $time and
     * $now (default: now), which keeps it trivially testable. Months are
     * 30 days and years 365 days — labels, not calendar arithmetic.
     * Anything under 5 seconds away is "just now".
     */
    public static function relative(DateTimeInterface|int $time, DateTimeInterface|int|null $now = null): string
    {
        $then = $time instanceof DateTimeInterface ? $time->getTimestamp() : $time;
        $nowTs = $now instanceof DateTimeInterface ? $now->getTimestamp() : ($now ?? time());

        $diff = $nowTs - $then;
        $abs = abs($diff);
        if ($abs < 5) {
            return 'just now';
        }

        $units = [
            [31536000, 'year'],
            [2592000, 'month'],
            [604800, 'week'],
            [86400, 'day'],
            [3600, 'hour'],
            [60, 'minute'],
            [1, 'second'],
        ];
        foreach ($units as [$size, $label]) {
            if ($abs >= $size) {
                $amount = intdiv($abs, $size);
                $phrase = $amount . ' ' . $label . ($amount === 1 ? '' : 's');
                return $diff > 0 ? $phrase . ' ago' : 'in ' . $phrase;
            }
        }

        return 'just now'; // unreachable: $abs >= 5 always matches "second"
    }

    /** Ordinal: 1 → "1st", 2 → "2nd", 11 → "11th", 23 → "23rd", -4 → "-4th". */
    public static function ordinal(int $number): string
    {
        $abs = abs($number);
        $lastTwo = $abs % 100;
        if ($lastTwo >= 11 && $lastTwo <= 13) {
            return $number . 'th';
        }

        return $number . match ($abs % 10) {
            1 => 'st',
            2 => 'nd',
            3 => 'rd',
            default => 'th',
        };
    }

    /**
     * Compact count for stats and badges: 999 → "999", 1234 → "1.2K",
     * 3400000 → "3.4M", -1500000000 → "-1.5B". One decimal, trimmed.
     */
    public static function compactNumber(int|float $number): string
    {
        if (!is_finite((float) $number)) {
            throw new InvalidArgumentException('Number must be finite.');
        }

        $sign = $number < 0 ? '-' : '';
        $value = abs((float) $number);
        $units = ['', 'K', 'M', 'B', 'T'];
        $unit = 0;
        while ($value >= 1000 && $unit < count($units) - 1) {
            $value /= 1000;
            $unit++;
        }
        // 999950 → "1000K" after rounding; promote to "1M" instead.
        if ($unit > 0 && round($value, 1) >= 1000 && $unit < count($units) - 1) {
            $value /= 1000;
            $unit++;
        }

        $formatted = $unit === 0
            ? (string) (int) round($value)
            : self::trimZeros(number_format($value, 1, '.', ''));

        return $sign . $formatted . $units[$unit];
    }

    /**
     * Natural-language list: ["a"] → "a", ["a","b"] → "a and b",
     * ["a","b","c"] → "a, b, and c" (Oxford comma; pass false to drop it).
     * Empty strings are skipped; an empty list gives "".
     *
     * @param array<int, string> $items
     */
    public static function listJoin(array $items, bool $oxfordComma = true): string
    {
        $items = array_values(array_filter(
            array_map(static fn ($item): string => trim((string) $item), $items),
            static fn (string $item): bool => $item !== '',
        ));

        return match (count($items)) {
            0 => '',
            1 => $items[0],
            2 => $items[0] . ' and ' . $items[1],
            default => implode(', ', array_slice($items, 0, -1))
                . ($oxfordComma ? ',' : '')
                . ' and ' . end($items),
        };
    }

    private static function trimZeros(string $formatted): string
    {
        return str_contains($formatted, '.')
            ? rtrim(rtrim($formatted, '0'), '.')
            : $formatted;
    }
}
