<?php

require __DIR__ . '/BusinessDays.php';
require __DIR__ . '/helpers.php';

use App\Helpers\BusinessDays;

// A small delivery-date scenario. 11 Dec 2026 is a Friday.
BusinessDays::setHolidays(['2026-12-25', '2027-01-01']);

$orderDate = '2026-12-11'; // Friday
echo "Order placed:        {$orderDate} (Friday)\n";
echo 'Is it a business day? ' . (is_business_day($orderDate) ? 'yes' : 'no') . "\n";
echo 'Dispatch (next business day): ' . next_business_day($orderDate)->format('Y-m-d') . "\n";
echo 'Delivery in 3 business days:  ' . add_business_days($orderDate, 3)->format('Y-m-d') . "\n";
echo 'Delivery in 10 business days: ' . add_business_days($orderDate, 10)->format('Y-m-d')
    . " (skips weekends and the 25 Dec holiday)\n";
echo 'Business days until 31 Dec:   ' . business_days_between($orderDate, '2026-12-31') . "\n";
echo 'Working days next week:       '
    . implode(', ', BusinessDays::listBusinessDays('2026-12-14', '2026-12-20')) . "\n";

// Fri/Sat weekend (common in parts of the Gulf):
BusinessDays::reset();
BusinessDays::setWeekend([5, 6]);
echo "\nWith a Fri/Sat weekend, Sunday 2026-12-13 is a business day: "
    . (is_business_day('2026-12-13') ? 'yes' : 'no') . "\n";
