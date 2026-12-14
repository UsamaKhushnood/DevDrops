<?php

require __DIR__ . '/BusinessDays.php';
require __DIR__ . '/helpers.php';

use App\Helpers\BusinessDays;

$passed = 0;
$failed = 0;

function check(string $label, mixed $actual, mixed $expected): void
{
    global $passed, $failed;
    if ($actual === $expected) {
        $passed++;
        echo "PASS  {$label}\n";
    } else {
        $failed++;
        echo "FAIL  {$label} — expected " . var_export($expected, true)
            . ', got ' . var_export($actual, true) . "\n";
    }
}

function checkThrows(string $label, callable $fn): void
{
    global $passed, $failed;
    try {
        $fn();
        $failed++;
        echo "FAIL  {$label} — expected InvalidArgumentException, nothing thrown\n";
    } catch (InvalidArgumentException) {
        $passed++;
        echo "PASS  {$label}\n";
    }
}

$ymd = fn (DateTimeImmutable $d): string => $d->format('Y-m-d');

// December 2026: 11 Fri, 12 Sat, 13 Sun, 14 Mon ... 18 Fri, 21 Mon, 25 Fri.
BusinessDays::reset();

check('Friday is a business day', BusinessDays::isBusinessDay('2026-12-11'), true);
check('Saturday is not', BusinessDays::isBusinessDay('2026-12-12'), false);
check('Sunday is not', BusinessDays::isBusinessDay('2026-12-13'), false);
check('Monday is', BusinessDays::isBusinessDay('2026-12-14'), true);
check('isWeekend Saturday', BusinessDays::isWeekend('2026-12-12'), true);
check('isWeekend Monday', BusinessDays::isWeekend('2026-12-14'), false);
check('no holidays by default', BusinessDays::isHoliday('2026-12-25'), false);

check('next after Friday is Monday', $ymd(BusinessDays::nextBusinessDay('2026-12-11')), '2026-12-14');
check('next after Saturday is Monday', $ymd(BusinessDays::nextBusinessDay('2026-12-12')), '2026-12-14');
check('next includeSelf on Friday stays', $ymd(BusinessDays::nextBusinessDay('2026-12-11', true)), '2026-12-11');
check('next includeSelf on Saturday moves', $ymd(BusinessDays::nextBusinessDay('2026-12-12', true)), '2026-12-14');
check('previous before Monday is Friday', $ymd(BusinessDays::previousBusinessDay('2026-12-14')), '2026-12-11');
check('previous includeSelf on Monday stays', $ymd(BusinessDays::previousBusinessDay('2026-12-14', true)), '2026-12-14');

check('add 1 to Friday', $ymd(BusinessDays::addBusinessDays('2026-12-11', 1)), '2026-12-14');
check('add 3 to Friday', $ymd(BusinessDays::addBusinessDays('2026-12-11', 3)), '2026-12-16');
check('add 5 to Monday is next Monday', $ymd(BusinessDays::addBusinessDays('2026-12-14', 5)), '2026-12-21');
check('add 0 on Saturday returns Saturday', $ymd(BusinessDays::addBusinessDays('2026-12-12', 0)), '2026-12-12');
check('add -1 to Monday is Friday', $ymd(BusinessDays::addBusinessDays('2026-12-14', -1)), '2026-12-11');
check('subtract 3 from Wednesday', $ymd(BusinessDays::subtractBusinessDays('2026-12-16', 3)), '2026-12-11');

check('Mon to Fri is 4', BusinessDays::businessDaysBetween('2026-12-14', '2026-12-18'), 4);
check('Mon to Fri inclusive is 5', BusinessDays::businessDaysBetween('2026-12-14', '2026-12-18', true), 5);
check('Fri to Mon is 1', BusinessDays::businessDaysBetween('2026-12-11', '2026-12-14'), 1);
check('same day is 0', BusinessDays::businessDaysBetween('2026-12-14', '2026-12-14'), 0);
check('same day inclusive is 1', BusinessDays::businessDaysBetween('2026-12-14', '2026-12-14', true), 1);
check('reversed is negative', BusinessDays::businessDaysBetween('2026-12-18', '2026-12-14'), -4);
check('between matches add', BusinessDays::businessDaysBetween(
    '2026-12-11',
    BusinessDays::addBusinessDays('2026-12-11', 7)
), 7);

check('list Fri to Wed skips weekend', BusinessDays::listBusinessDays('2026-12-11', '2026-12-16'),
    ['2026-12-11', '2026-12-14', '2026-12-15', '2026-12-16']);
check('list reversed range is empty', BusinessDays::listBusinessDays('2026-12-16', '2026-12-11'), []);

// Holidays
BusinessDays::setHolidays(['2026-12-25', '2026-12-25', new DateTimeImmutable('2027-01-01')]);
check('holidays deduped and sorted', BusinessDays::holidays(), ['2026-12-25', '2027-01-01']);
check('Christmas (Friday) is a holiday', BusinessDays::isHoliday('2026-12-25'), true);
check('holiday is not a business day', BusinessDays::isBusinessDay('2026-12-25'), false);
check('add 1 over Christmas + weekend', $ymd(BusinessDays::addBusinessDays('2026-12-24', 1)), '2026-12-28');
check('next after Dec 31 skips Jan 1 holiday', $ymd(BusinessDays::nextBusinessDay('2026-12-31')), '2027-01-04');
BusinessDays::addHoliday('2026-12-15');
check('addHoliday blocks Tuesday', BusinessDays::isBusinessDay('2026-12-15'), false);
check('add 3 to Friday with Tuesday holiday', $ymd(BusinessDays::addBusinessDays('2026-12-11', 3)), '2026-12-17');
BusinessDays::clearHolidays();
check('clearHolidays restores Tuesday', BusinessDays::isBusinessDay('2026-12-15'), true);

// Fri/Sat weekend
BusinessDays::setWeekend([5, 6]);
check('Fri/Sat weekend: Friday off', BusinessDays::isBusinessDay('2026-12-11'), false);
check('Fri/Sat weekend: Sunday works', BusinessDays::isBusinessDay('2026-12-13'), true);
check('Fri/Sat weekend: add 1 to Thursday is Sunday', $ymd(BusinessDays::addBusinessDays('2026-12-10', 1)), '2026-12-13');
BusinessDays::reset();
check('reset restores Sat/Sun weekend', BusinessDays::weekend(), [6, 7]);
check('reset clears holidays', BusinessDays::holidays(), []);

// DateTime input keeps its date, drops the time
$withTime = new DateTimeImmutable('2026-12-11 23:45:00');
check('DateTimeImmutable input normalised', BusinessDays::nextBusinessDay($withTime)->format('Y-m-d H:i'), '2026-12-14 00:00');

// Global helpers
check('is_business_day helper', is_business_day('2026-12-14'), true);
check('next_business_day helper', $ymd(next_business_day('2026-12-11')), '2026-12-14');
check('add_business_days helper', $ymd(add_business_days('2026-12-11', 3)), '2026-12-16');
check('business_days_between helper', business_days_between('2026-12-14', '2026-12-18'), 4);

// Invalid input
checkThrows('garbage date throws', fn () => BusinessDays::isBusinessDay('not-a-date'));
checkThrows('overflow date throws', fn () => BusinessDays::isBusinessDay('2026-02-30'));
checkThrows('wrong format throws', fn () => BusinessDays::isBusinessDay('14/12/2026'));
checkThrows('weekend day out of range throws', fn () => BusinessDays::setWeekend([8]));
checkThrows('seven-day weekend throws', fn () => BusinessDays::setWeekend([1, 2, 3, 4, 5, 6, 7]));

echo "\n{$passed} passed, {$failed} failed\n";
exit($failed === 0 ? 0 : 1);
