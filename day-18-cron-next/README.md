# cron-next

Parse a 5-field cron expression and compute when it runs next — the piece
you need for "next run: …" labels, schedule previews, and validating a
cron field in a form before it reaches the server. One file, zero
dependencies, Node and browser (ES module).

## Install

Copy `cronNext.js` into your project.

## Usage

```js
import { nextRun, nextRuns, matches, isValidCron } from './cronNext.js'

nextRun('30 9 * * MON-FRI')
// → Date of the next weekday 09:30 (local time), strictly after now

nextRuns('*/15 * * * *', 3)
// → the next three quarter-hour marks

nextRun('0 0 29 2 *', new Date(2026, 11, 24))
// → 29 Feb 2028 — leap years handled

nextRun('0 0 31 2 *')   // February 31st never happens
// → null (searches ~5 years, then gives up instead of looping forever)

matches('0 12 * * SUN', new Date())  // does it fire this minute?
isValidCron('61 * * * *')            // false — never throws
```

Every function accepts either an expression string or a schedule object
from `parseCron()`, so a hot path can parse once and reuse:

```js
import { parseCron, nextRun } from './cronNext.js'

const schedule = parseCron('30 9 * * MON-FRI') // throws on invalid input,
                                               // with a field-specific message
nextRun(schedule, someDate)
```

## Supported syntax

```
┌───────────── minute        0-59
│ ┌─────────── hour          0-23
│ │ ┌───────── day of month  1-31
│ │ │ ┌─────── month         1-12  (or JAN-DEC)
│ │ │ │ ┌───── day of week   0-7   (or SUN-SAT; 0 and 7 = Sunday)
│ │ │ │ │
* * * * *
```

Per field: `*`, `*/step`, a single value, `low-high`, `low-high/step`,
`value/step` (means `value-max/step`), and comma lists of any of those —
e.g. `0,30 9-17/2 * * MON,WED,FRI`. Names are case-insensitive.

Aliases: `@yearly`, `@annually`, `@monthly`, `@weekly`, `@daily`,
`@midnight`, `@hourly`.

**Day rule** (standard cron, and the one that surprises people): when
*both* day-of-month and day-of-week are restricted, a day matches if
*either* field matches — `0 0 1 * MON` runs on the 1st of the month
*and* every Monday. When one of them is `*`, the other alone decides.

## Notes

- Times are **local time**, like system cron. There is no timezone
  parameter; convert before/after if you schedule in UTC.
- `nextRun` is strictly after the `from` date (default: now) and returns
  a `Date` with seconds zeroed, or `null` if the schedule never fires
  within ~5 years.
- No seconds field, no `@reboot`, no `L`/`#`/`?` extensions — plain
  5-field cron, exactly what crontab and most schedulers accept.

## Tests

```bash
node --test cronNext.test.mjs   # 13 tests
node example.mjs                # prints next runs for a few sample jobs
```
