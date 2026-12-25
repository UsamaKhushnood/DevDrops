<?php

declare(strict_types=1);

require __DIR__ . '/Humanize.php';
require __DIR__ . '/helpers.php';

use DevDrops\Humanize\Humanize;

// A file-upload card
echo 'Report.pdf — ' . Humanize::bytes(2_481_203) . PHP_EOL;        // 2.48 MB
echo 'Backup.zip — ' . Humanize::bytes(734_003_200, 1, true) . PHP_EOL; // 700 MiB

// A video / job duration
echo 'Runtime: ' . Humanize::duration(5025) . PHP_EOL;              // 1h 23m
echo 'Runtime: ' . Humanize::duration(5025, true) . PHP_EOL;        // 1 hour 23 minutes

// Feed timestamps (pass $now in tests; omit it in real code)
$now = time();
echo 'Posted ' . Humanize::relative($now - 300, $now) . PHP_EOL;    // 5 minutes ago
echo 'Starts ' . Humanize::relative($now + 172800, $now) . PHP_EOL; // in 2 days

// Leaderboard + stats
echo 'You finished ' . Humanize::ordinal(23) . ' of '
    . Humanize::compactNumber(12_400) . ' runners' . PHP_EOL;       // 23rd of 12.4K

// Natural-language list
echo 'Shared with ' . humanize_list(['Ali', 'Sara', 'Bilal']) . PHP_EOL;
