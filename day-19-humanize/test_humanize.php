<?php

declare(strict_types=1);

require __DIR__ . '/Humanize.php';
require __DIR__ . '/helpers.php';

use DevDrops\Humanize\Humanize;

$passed = 0;
$failed = 0;

function check(string $label, mixed $actual, mixed $expected): void
{
    global $passed, $failed;
    if ($actual === $expected) {
        $passed++;
    } else {
        $failed++;
        echo "FAIL {$label}: expected " . var_export($expected, true)
            . ', got ' . var_export($actual, true) . PHP_EOL;
    }
}

function checkThrows(string $label, callable $fn): void
{
    global $passed, $failed;
    try {
        $fn();
        $failed++;
        echo "FAIL {$label}: expected InvalidArgumentException, nothing thrown" . PHP_EOL;
    } catch (InvalidArgumentException) {
        $passed++;
    }
}

// --- bytes -------------------------------------------------------------
check('bytes zero', Humanize::bytes(0), '0 B');
check('bytes small', Humanize::bytes(512), '512 B');
check('bytes decimal KB', Humanize::bytes(1500), '1.5 KB');
check('bytes exact KB trims zeros', Humanize::bytes(1000), '1 KB');
check('bytes MB', Humanize::bytes(2_500_000), '2.5 MB');
check('bytes precision', Humanize::bytes(1234, 1), '1.2 KB');
check('bytes precision 0', Humanize::bytes(1999, 0), '2 KB');
check('bytes binary KiB', Humanize::bytes(1536, 2, true), '1.5 KiB');
check('bytes binary MiB', Humanize::bytes(1048576, 2, true), '1 MiB');
check('bytes negative', Humanize::bytes(-1500), '-1.5 KB');
check('bytes rounding promotes unit', Humanize::bytes(999999), '1 MB');
check('bytes exabytes', Humanize::bytes(5e18), '5 EB');
check('bytes beyond EB stays in EB', Humanize::bytes(5e21), '5000 EB');
checkThrows('bytes negative precision', fn () => Humanize::bytes(100, -1));
checkThrows('bytes INF', fn () => Humanize::bytes(INF));

// --- duration ----------------------------------------------------------
check('duration zero', Humanize::duration(0), '0s');
check('duration zero long', Humanize::duration(0, true), '0 seconds');
check('duration seconds', Humanize::duration(45), '45s');
check('duration minutes+seconds', Humanize::duration(125), '2m 5s');
check('duration hours+minutes', Humanize::duration(8100), '2h 15m');
check('duration long', Humanize::duration(8100, true), '2 hours 15 minutes');
check('duration long singular', Humanize::duration(3661, true), '1 hour 1 minute');
check('duration two largest units only', Humanize::duration(90061), '1d 1h');
check('duration exact day', Humanize::duration(86400), '1d');
check('duration negative', Humanize::duration(-90), '-1m 30s');
check('duration rounds sub-second', Humanize::duration(59.6), '1m');
checkThrows('duration NAN', fn () => Humanize::duration(NAN));

// --- relative ----------------------------------------------------------
$now = 1_767_000_000; // fixed "now" so the test never depends on the clock
check('relative just now past', Humanize::relative($now - 3, $now), 'just now');
check('relative just now future', Humanize::relative($now + 3, $now), 'just now');
check('relative seconds', Humanize::relative($now - 30, $now), '30 seconds ago');
check('relative one minute', Humanize::relative($now - 60, $now), '1 minute ago');
check('relative minutes', Humanize::relative($now - 300, $now), '5 minutes ago');
check('relative hours', Humanize::relative($now - 7200, $now), '2 hours ago');
check('relative days', Humanize::relative($now - 172800, $now), '2 days ago');
check('relative weeks', Humanize::relative($now - 1209600, $now), '2 weeks ago');
check('relative months', Humanize::relative($now - 5184000, $now), '2 months ago');
check('relative year', Humanize::relative($now - 31536000, $now), '1 year ago');
check('relative future', Humanize::relative($now + 172800, $now), 'in 2 days');
check(
    'relative accepts DateTime',
    Humanize::relative(new DateTimeImmutable('@' . ($now - 3600)), $now),
    '1 hour ago',
);

// --- ordinal -----------------------------------------------------------
check('ordinal 1', Humanize::ordinal(1), '1st');
check('ordinal 2', Humanize::ordinal(2), '2nd');
check('ordinal 3', Humanize::ordinal(3), '3rd');
check('ordinal 4', Humanize::ordinal(4), '4th');
check('ordinal 11', Humanize::ordinal(11), '11th');
check('ordinal 12', Humanize::ordinal(12), '12th');
check('ordinal 13', Humanize::ordinal(13), '13th');
check('ordinal 21', Humanize::ordinal(21), '21st');
check('ordinal 22', Humanize::ordinal(22), '22nd');
check('ordinal 23', Humanize::ordinal(23), '23rd');
check('ordinal 101', Humanize::ordinal(101), '101st');
check('ordinal 111', Humanize::ordinal(111), '111th');
check('ordinal negative', Humanize::ordinal(-4), '-4th');
check('ordinal zero', Humanize::ordinal(0), '0th');

// --- compactNumber -----------------------------------------------------
check('compact small', Humanize::compactNumber(999), '999');
check('compact zero', Humanize::compactNumber(0), '0');
check('compact K', Humanize::compactNumber(1234), '1.2K');
check('compact exact K trims', Humanize::compactNumber(1000), '1K');
check('compact M', Humanize::compactNumber(3_400_000), '3.4M');
check('compact B negative', Humanize::compactNumber(-1_500_000_000), '-1.5B');
check('compact rounding promotes', Humanize::compactNumber(999950), '1M');
check('compact caps at T', Humanize::compactNumber(2.5e15), '2500T');
checkThrows('compact INF', fn () => Humanize::compactNumber(-INF));

// --- listJoin ----------------------------------------------------------
check('list empty', Humanize::listJoin([]), '');
check('list one', Humanize::listJoin(['apples']), 'apples');
check('list two', Humanize::listJoin(['apples', 'pears']), 'apples and pears');
check('list three oxford', Humanize::listJoin(['a', 'b', 'c']), 'a, b, and c');
check('list three no oxford', Humanize::listJoin(['a', 'b', 'c'], false), 'a, b and c');
check('list skips blanks', Humanize::listJoin(['a', ' ', '', 'b']), 'a and b');
check('list trims', Humanize::listJoin([' a ', ' b ']), 'a and b');

// --- global helpers ----------------------------------------------------
check('helper bytes', humanize_bytes(1500), '1.5 KB');
check('helper duration', humanize_duration(90), '1m 30s');
check('helper relative', humanize_relative($now - 60, $now), '1 minute ago');
check('helper ordinal', humanize_ordinal(3), '3rd');
check('helper compact', humanize_compact(1234), '1.2K');
check('helper list', humanize_list(['a', 'b', 'c']), 'a, b, and c');

echo PHP_EOL . "{$passed} passed, {$failed} failed" . PHP_EOL;
exit($failed === 0 ? 0 : 1);
