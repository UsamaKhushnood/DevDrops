# Humanize

Human-readable formatting for the values every app ends up showing — file
sizes, durations, "5 minutes ago", ordinals, compact counts and
natural-language lists — in one dependency-free PHP file. No Carbon, no
`intl` extension, so it drops into plain PHP or Laravel as-is.

## Install

Copy `Humanize.php` into your project (and `helpers.php` too if you want
the global `humanize_*()` functions). In Laravel, put the class in
`app/Support/` and adjust the namespace, or just require the file.

## Usage

```php
use DevDrops\Humanize\Humanize;

Humanize::bytes(2_481_203);            // "2.48 MB"
Humanize::bytes(734_003_200, 1, true); // "700 MiB"  (1024-based)
Humanize::bytes(1500);                 // "1.5 KB"
Humanize::bytes(1000);                 // "1 KB"     (trailing zeros trimmed)

Humanize::duration(5025);              // "1h 23m"
Humanize::duration(5025, true);        // "1 hour 23 minutes"
Humanize::duration(90061);             // "1d 1h"    (two largest units only)

Humanize::relative($post->created_at); // "5 minutes ago" / "in 2 days"
Humanize::relative(time() - 300);      // timestamps work too

Humanize::ordinal(23);                 // "23rd"  (11th/12th/13th handled)
Humanize::compactNumber(12_400);       // "12.4K"
Humanize::compactNumber(3_400_000);    // "3.4M"

Humanize::listJoin(['Ali', 'Sara', 'Bilal']);        // "Ali, Sara, and Bilal"
Humanize::listJoin(['Ali', 'Sara', 'Bilal'], false); // "Ali, Sara and Bilal"
```

With `helpers.php` loaded, the same calls exist as `humanize_bytes()`,
`humanize_duration()`, `humanize_relative()`, `humanize_ordinal()`,
`humanize_compact()` and `humanize_list()` — handy in Blade templates.
Each helper is `function_exists`-guarded, so it never collides with a
function your app already defines.

## Notes

- `bytes()` uses decimal units (1000-based KB/MB) by default, matching
  how disks and most UIs label sizes; pass `true` for binary KiB/MiB.
  Rounding that would print "1000 KB" promotes to "1 MB" instead.
- `relative()` takes an optional `$now` (timestamp or `DateTimeInterface`)
  so tests never depend on the clock. Months count as 30 days and years
  as 365 — these are labels, not calendar arithmetic. Under 5 seconds
  either way is "just now".
- `duration()` shows at most the two largest non-zero units and rounds
  sub-second input to whole seconds. Negative values get a leading `-`.
- Non-finite input (`INF`/`NAN`) and negative precision throw
  `InvalidArgumentException` rather than printing nonsense.

## Tests

```bash
php test_humanize.php   # 75 checks, exits non-zero on failure
php example.php         # prints a few sample labels
```

Requires PHP 8.0+ (union types, `match`, named arguments in your code if
you like them).
