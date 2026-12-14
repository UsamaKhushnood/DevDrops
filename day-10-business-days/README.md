# Business Days

A small, dependency-free PHP helper for business-day arithmetic in a Laravel app — or any plain PHP project. Built for delivery dates, deadlines, SLA timers and "3 working days" promises that have to skip weekends and holidays.

## What it does

- **Check** whether a date is a business day, a weekend day, or a holiday
- **Add / subtract** business days: Friday + 3 business days = Wednesday
- **Count** business days between two dates (matching `addBusinessDays`, or inclusive of both ends)
- **Next / previous** business day, with an option to include the date itself
- **List** every business day in a range
- **Configurable weekend** — Sat/Sun by default, Fri/Sat with one call
- **Holiday list** you set once (for example from your database or config)

Dates can be `'Y-m-d'` strings or any `DateTimeInterface` (including Carbon). Results are `DateTimeImmutable` at midnight.

## Install (Laravel)

Copy `BusinessDays.php` and `helpers.php` to `app/Helpers/`, then autoload the global helpers in `composer.json`:

```json
"autoload": {
    "files": ["app/Helpers/helpers.php"],
    "psr-4": { "App\\": "app/" }
}
```

Then run `composer dump-autoload`. No packages, no service provider.

Set your holidays once, for example in `AppServiceProvider::boot()`:

```php
use App\Helpers\BusinessDays;

BusinessDays::setHolidays(['2026-12-25', '2027-01-01']);
```

Plain PHP works too — just `require` both files (see `example.php`).

## Usage

```php
use App\Helpers\BusinessDays;

// 11 Dec 2026 is a Friday, 12–13 Dec is the weekend.
BusinessDays::isBusinessDay('2026-12-11');        // true
BusinessDays::isBusinessDay('2026-12-12');        // false (Saturday)

BusinessDays::nextBusinessDay('2026-12-11')
    ->format('Y-m-d');                            // 2026-12-14 (Monday)
BusinessDays::nextBusinessDay('2026-12-11', true)
    ->format('Y-m-d');                            // 2026-12-11 (already a business day)
BusinessDays::previousBusinessDay('2026-12-14')
    ->format('Y-m-d');                            // 2026-12-11 (Friday)

BusinessDays::addBusinessDays('2026-12-11', 3)
    ->format('Y-m-d');                            // 2026-12-16 (Wednesday)
BusinessDays::addBusinessDays('2026-12-14', -1)
    ->format('Y-m-d');                            // 2026-12-11
BusinessDays::subtractBusinessDays('2026-12-16', 3)
    ->format('Y-m-d');                            // 2026-12-11

BusinessDays::businessDaysBetween('2026-12-14', '2026-12-18');        // 4
BusinessDays::businessDaysBetween('2026-12-14', '2026-12-18', true);  // 5 (both ends)
BusinessDays::businessDaysBetween('2026-12-18', '2026-12-14');        // -4

BusinessDays::listBusinessDays('2026-12-11', '2026-12-16');
// ['2026-12-11', '2026-12-14', '2026-12-15', '2026-12-16']

// Holidays are skipped everywhere:
BusinessDays::setHolidays(['2026-12-25']);
BusinessDays::isHoliday('2026-12-25');            // true
BusinessDays::addBusinessDays('2026-12-24', 1)
    ->format('Y-m-d');                            // 2026-12-28 (25th holiday, 26–27 weekend)
BusinessDays::clearHolidays();

// Fri/Sat weekend instead of Sat/Sun (ISO days: 1 = Mon ... 7 = Sun):
BusinessDays::setWeekend([5, 6]);
BusinessDays::isBusinessDay('2026-12-13');        // true (Sunday is a working day)
BusinessDays::reset();                            // back to no holidays, Sat/Sun weekend

// Global helpers (after autoloading helpers.php)
is_business_day('2026-12-14');                    // true
add_business_days('2026-12-11', 3)->format('Y-m-d');   // 2026-12-16
business_days_between('2026-12-14', '2026-12-18');     // 4
next_business_day('2026-12-11')->format('Y-m-d');      // 2026-12-14
```

## Semantics worth knowing

- `addBusinessDays()` never counts the start date, so `+1` from a Friday is Monday, and `businessDaysBetween($a, addBusinessDays($a, $n)) === $n`.
- `addBusinessDays($date, 0)` returns `$date` unchanged, even on a weekend — use `nextBusinessDay($date, true)` to roll a date forward to the next working day.
- Invalid dates (`'not-a-date'`, `'2026-02-30'`, `'14/12/2026'`) throw `InvalidArgumentException` instead of silently rolling over.
- Configuration is static, so set holidays/weekend once at boot. In tests (or long-running workers like Octane) call `BusinessDays::reset()` between cases.

## Run the tests / example

```bash
php test_business_days.php   # 51 checks
php example.php              # delivery-date scenario
```

Requires PHP 8.1+ (union types). No dependencies.

---

Day 10 of [DevDrops](../) — one small, finished dev tool every day.
