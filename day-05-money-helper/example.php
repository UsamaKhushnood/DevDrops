<?php

/**
 * Example: pricing one course in several currencies.
 *
 *     php example.php
 */

require __DIR__ . '/Money.php';
require __DIR__ . '/helpers.php';

use App\Helpers\Money;

$course = 'Noorani Qaida';
$pricePkr = 10000;

echo "Course: {$course}\n";
echo "  Pakistan:  " . Money::format($pricePkr, 'PKR') . "\n";
echo "  USA:       " . Money::format(Money::convert($pricePkr, 'PKR', 'USD'), 'USD') . "\n";
echo "  Canada:    " . Money::format(Money::convert($pricePkr, 'PKR', 'CAD'), 'CAD') . "\n";
echo "  Dubai:     " . Money::format(Money::convert($pricePkr, 'PKR', 'AED'), 'AED') . "\n";
echo "  UK:        " . Money::format(Money::convert($pricePkr, 'PKR', 'GBP'), 'GBP') . "\n";
echo "\n";

echo "Monthly revenue of 12 students, compact: ";
echo Money::formatCompact($pricePkr * 12, 'PKR') . "\n";

echo "A payment of Rs 10,000 is " . Money::toMinor($pricePkr, 'PKR') . " paisa.\n";
echo "Parsed back from text: " . Money::parse('Rs 10,000') . "\n";
echo "Global helper: " . money(10000, 'PKR') . "\n";
