<?php

use App\Helpers\Money;

if (!function_exists('money')) {
    /**
     * Format an amount for display: money(10000, 'PKR') => "Rs 10,000".
     */
    function money(float $amount, string $currency = 'PKR', ?int $decimals = null): string
    {
        return Money::format($amount, $currency, $decimals);
    }
}

if (!function_exists('money_parse')) {
    /**
     * Parse a formatted amount back to a float: money_parse('Rs 10,000') => 10000.0.
     */
    function money_parse(string $value): ?float
    {
        return Money::parse($value);
    }
}

if (!function_exists('money_convert')) {
    /**
     * Convert between currencies: money_convert(30, 'USD', 'PKR') => ~8340.0.
     */
    function money_convert(float $amount, string $from, string $to): float
    {
        return Money::convert($amount, $from, $to);
    }
}
