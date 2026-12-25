<?php

declare(strict_types=1);

use DevDrops\Humanize\Humanize;

/*
 * Optional global helpers, in the Laravel style. Require this file (after
 * Humanize.php) only if you want humanize_*() functions; the class works
 * fine on its own. Each helper is guarded, so it never collides with a
 * function your app already defines.
 */

if (!function_exists('humanize_bytes')) {
    function humanize_bytes(int|float $bytes, int $precision = 2, bool $binary = false): string
    {
        return Humanize::bytes($bytes, $precision, $binary);
    }
}

if (!function_exists('humanize_duration')) {
    function humanize_duration(int|float $seconds, bool $long = false): string
    {
        return Humanize::duration($seconds, $long);
    }
}

if (!function_exists('humanize_relative')) {
    function humanize_relative(DateTimeInterface|int $time, DateTimeInterface|int|null $now = null): string
    {
        return Humanize::relative($time, $now);
    }
}

if (!function_exists('humanize_ordinal')) {
    function humanize_ordinal(int $number): string
    {
        return Humanize::ordinal($number);
    }
}

if (!function_exists('humanize_compact')) {
    function humanize_compact(int|float $number): string
    {
        return Humanize::compactNumber($number);
    }
}

if (!function_exists('humanize_list')) {
    /** @param array<int, string> $items */
    function humanize_list(array $items, bool $oxfordComma = true): string
    {
        return Humanize::listJoin($items, $oxfordComma);
    }
}
