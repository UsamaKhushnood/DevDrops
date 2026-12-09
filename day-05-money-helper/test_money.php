<?php

/**
 * Tests for the Money helper — plain PHP, no framework or PHPUnit needed.
 *
 *     php test_money.php
 *
 * Exits 0 when every check passes, 1 otherwise.
 */

require __DIR__ . '/Money.php';
require __DIR__ . '/helpers.php';

use App\Helpers\Money;

$passed = 0;
$failed = 0;

function check(string $name, mixed $actual, mixed $expected): void
{
    global $passed, $failed;

    $ok = $actual === $expected
        || (is_float($actual) && is_float($expected) && abs($actual - $expected) < 0.0001);

    if ($ok) {
        $passed++;
        echo "  PASS  {$name}\n";
    } else {
        $failed++;
        echo "  FAIL  {$name}\n";
        echo "        expected: " . var_export($expected, true) . "\n";
        echo "        actual:   " . var_export($actual, true) . "\n";
    }
}

echo "Money::format()\n";
check('PKR whole rupees', Money::format(10000, 'PKR'), 'Rs 10,000');
check('USD two decimals', Money::format(30, 'USD'), '$ 30.00');
check('GBP symbol', Money::format(12.5, 'GBP'), '£ 12.50');
check('CAD symbol', Money::format(40, 'CAD'), 'CA$ 40.00');
check('AED symbol', Money::format(110, 'AED'), 'AED 110.00');
check('default currency is PKR', Money::format(5000), 'Rs 5,000');
check('explicit decimals override', Money::format(10000, 'PKR', 2), 'Rs 10,000.00');
check('negative amount', Money::format(-250, 'USD'), '-$ 250.00');
check('zero', Money::format(0, 'USD'), '$ 0.00');
check('unknown currency falls back to code', Money::format(99, 'XYZ'), 'XYZ 99.00');

echo "Money::formatCompact()\n";
check('thousands', Money::formatCompact(25000, 'USD'), '$ 25.00K');
check('millions', Money::formatCompact(1500000, 'PKR'), 'Rs 1.50M');
check('billions', Money::formatCompact(2500000000, 'USD'), '$ 2.50B');
check('small amount stays normal', Money::formatCompact(500, 'PKR'), 'Rs 500');
check('negative compact', Money::formatCompact(-2000000, 'USD'), '-$ 2.00M');

echo "Money::parse()\n";
check('rupees with symbol', Money::parse('Rs 10,000'), 10000.0);
check('dollars with cents', Money::parse('$30.50'), 30.5);
check('plain number with comma', Money::parse('1,250.75'), 1250.75);
check('CAD symbol', Money::parse('CA$ 40.00'), 40.0);
check('parentheses mean negative', Money::parse('(Rs 500)'), -500.0);
check('leading minus', Money::parse('-$25.00'), -25.0);
check('empty string', Money::parse(''), null);
check('no digits at all', Money::parse('free'), null);
check('round trip format -> parse', Money::parse(Money::format(12345.67, 'USD')), 12345.67);

echo "Money::convert()\n";
check('USD to PKR at default rate', Money::convert(30, 'USD', 'PKR'), 8340.0);
check('PKR to USD at default rate', Money::convert(8340, 'PKR', 'USD'), 30.0);
check('same currency is a no-op', Money::convert(42, 'USD', 'USD'), 42.0);
check('custom rates', Money::convert(100, 'USD', 'PKR', ['USD' => 1.0, 'PKR' => 280.0]), 28000.0);

echo "Money::toMinor() / fromMinor()\n";
check('dollars to cents', Money::toMinor(30.50, 'USD'), 3050);
check('cents back to dollars', Money::fromMinor(3050, 'USD'), 30.5);
check('rupees to paisa', Money::toMinor(10000, 'PKR'), 1000000);
check('round trip minor units', Money::fromMinor(Money::toMinor(19.99, 'EUR'), 'EUR'), 19.99);

echo "Money::round()\n";
check('PKR rounds to whole rupees', Money::round(10000.6, 'PKR'), 10001.0);
check('USD keeps two decimals', Money::round(30.556, 'USD'), 30.56);

echo "Global helpers (helpers.php)\n";
check('money()', money(10000, 'PKR'), 'Rs 10,000');
check('money_parse()', money_parse('Rs 10,000'), 10000.0);
check('money_convert()', money_convert(30, 'USD', 'PKR'), 8340.0);

echo "Money::setRates() / addCurrency()\n";
Money::setRates(['PKR' => 280.0]);
check('overridden rate is used', Money::convert(10, 'USD', 'PKR'), 2800.0);
Money::setRates(['PKR' => 278.0]); // restore default for the example script
Money::addCurrency('JPY', '¥', 0);
check('custom currency', Money::format(5000, 'JPY'), '¥ 5,000');

echo "\n{$passed} passed, {$failed} failed.\n";

exit($failed === 0 ? 0 : 1);
