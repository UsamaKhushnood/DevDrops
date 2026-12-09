<?php

namespace App\Helpers;

/**
 * Money — a small, dependency-free helper for formatting, parsing and
 * converting money amounts in a Laravel app (or any plain PHP project).
 *
 * Drop this file into `app/Helpers/` and either require it from
 * `composer.json`'s `autoload.files` or call it directly:
 *
 *     use App\Helpers\Money;
 *
 *     echo Money::format(10000, 'PKR');   // Rs 10,000
 *     echo Money::format(30, 'USD');      // $30.00
 *
 * No Laravel facades, no config files, no packages — pure PHP.
 */
class Money
{
    /**
     * Currency definitions: symbol, decimals normally shown, and the
     * minor-unit divisor (e.g. 100 cents to a dollar, 100 paisa to a rupee).
     */
    protected static array $currencies = [
        'PKR' => ['symbol' => 'Rs',  'decimals' => 0, 'minor' => 100],
        'USD' => ['symbol' => '$',   'decimals' => 2, 'minor' => 100],
        'GBP' => ['symbol' => '£',   'decimals' => 2, 'minor' => 100],
        'EUR' => ['symbol' => '€',   'decimals' => 2, 'minor' => 100],
        'CAD' => ['symbol' => 'CA$', 'decimals' => 2, 'minor' => 100],
        'AED' => ['symbol' => 'AED', 'decimals' => 2, 'minor' => 100],
        'INR' => ['symbol' => '₹',   'decimals' => 2, 'minor' => 100],
    ];

    /**
     * Exchange rates, expressed as "1 USD = X of this currency".
     * Override at runtime with Money::setRates() — e.g. from an API
     * or a config value — instead of editing this class.
     */
    protected static array $rates = [
        'PKR' => 278.00,
        'USD' => 1.00,
        'GBP' => 0.79,
        'EUR' => 0.92,
        'CAD' => 1.36,
        'AED' => 3.67,
        'INR' => 83.50,
    ];

    /** Replace the exchange-rate table (rates are "1 USD = X"). */
    public static function setRates(array $rates): void
    {
        static::$rates = array_merge(static::$rates, $rates);
    }

    /** Add or override a currency definition. */
    public static function addCurrency(string $code, string $symbol, int $decimals = 2, int $minor = 100): void
    {
        static::$currencies[strtoupper($code)] = [
            'symbol' => $symbol, 'decimals' => $decimals, 'minor' => $minor,
        ];
    }

    /** Format an amount, e.g. format(10000, 'PKR') => "Rs 10,000". */
    public static function format(float $amount, string $currency = 'PKR', ?int $decimals = null): string
    {
        $code = strtoupper($currency);
        $def = static::$currencies[$code] ?? ['symbol' => $code, 'decimals' => 2];
        $decimals ??= $def['decimals'];

        $sign = $amount < 0 ? '-' : '';
        $number = number_format(abs($amount), $decimals, '.', ',');

        return $sign . $def['symbol'] . ' ' . $number;
    }

    /**
     * Compact format for large amounts, e.g. formatCompact(1500000, 'PKR')
     * => "Rs 1.50M", formatCompact(25000, 'USD') => "$25.00K".
     */
    public static function formatCompact(float $amount, string $currency = 'PKR'): string
    {
        $code = strtoupper($currency);
        $def = static::$currencies[$code] ?? ['symbol' => $code, 'decimals' => 2];

        $sign = $amount < 0 ? '-' : '';
        $abs = abs($amount);

        if ($abs >= 1_000_000_000) {
            $value = $abs / 1_000_000_000;
            $suffix = 'B';
        } elseif ($abs >= 1_000_000) {
            $value = $abs / 1_000_000;
            $suffix = 'M';
        } elseif ($abs >= 1_000) {
            $value = $abs / 1_000;
            $suffix = 'K';
        } else {
            return static::format($amount, $currency);
        }

        return $sign . $def['symbol'] . ' ' . number_format($value, 2) . $suffix;
    }

    /**
     * Parse a formatted string back to a float.
     * Accepts "Rs 10,000", "$30.50", "CA$ 40", "1,250.75", "(Rs 500)".
     * Returns null when nothing numeric can be found.
     */
    public static function parse(string $value): ?float
    {
        $value = trim($value);
        if ($value === '') {
            return null;
        }

        $negative = false;
        if (str_starts_with($value, '(') && str_ends_with($value, ')')) {
            $negative = true;
            $value = substr($value, 1, -1);
        }

        // Keep digits, dots, commas and a leading minus; drop symbols/letters.
        $cleaned = preg_replace('/[^0-9.,-]/', '', $value);
        if ($cleaned === '' || $cleaned === null) {
            return null;
        }

        // A leading minus (or a minus after stripping) means negative.
        if (str_starts_with(ltrim($cleaned), '-')) {
            $negative = true;
        }

        $cleaned = str_replace(',', '', $cleaned);
        $cleaned = ltrim($cleaned, '-');

        if (!is_numeric($cleaned)) {
            return null;
        }

        $amount = (float) $cleaned;

        return $negative ? -$amount : $amount;
    }

    /**
     * Convert between currencies using the rate table.
     * convert(30, 'USD', 'PKR') => ~8340.00 (at the default rate).
     */
    public static function convert(float $amount, string $from, string $to, ?array $rates = null): float
    {
        $from = strtoupper($from);
        $to = strtoupper($to);

        if ($from === $to) {
            return $amount;
        }

        $rates ??= static::$rates;

        if (!isset($rates[$from], $rates[$to])) {
            throw new \InvalidArgumentException("No exchange rate for {$from} or {$to}.");
        }

        $inUsd = $amount / $rates[$from];

        return $inUsd * $rates[$to];
    }

    /** Convert a major-unit amount to minor units, e.g. toMinor(30.50, 'USD') => 3050. */
    public static function toMinor(float $amount, string $currency = 'PKR'): int
    {
        $minor = static::$currencies[strtoupper($currency)]['minor'] ?? 100;

        return (int) round($amount * $minor);
    }

    /** Convert minor units back to a major-unit float, e.g. fromMinor(3050, 'USD') => 30.5. */
    public static function fromMinor(int $minorAmount, string $currency = 'PKR'): float
    {
        $minor = static::$currencies[strtoupper($currency)]['minor'] ?? 100;

        return $minorAmount / $minor;
    }

    /** Round to the currency's normal decimals (PKR rounds to whole rupees). */
    public static function round(float $amount, string $currency = 'PKR'): float
    {
        $decimals = static::$currencies[strtoupper($currency)]['decimals'] ?? 2;

        return round($amount, $decimals);
    }
}
