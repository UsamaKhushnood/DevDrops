// Run with: node --test cronNext.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCron, matches, nextRun, nextRuns, isValidCron } from './cronNext.js';

// Local-time constructor helper: d(2026, 12, 24, 8, 30) = 24 Dec 2026 08:30 local.
const d = (y, mo, day, h = 0, mi = 0) => new Date(y, mo - 1, day, h, mi);

test('every minute: next run is the following minute, seconds zeroed', () => {
  const from = new Date(2026, 11, 24, 8, 30, 45);
  assert.equal(nextRun('* * * * *', from).getTime(), d(2026, 12, 24, 8, 31).getTime());
});

test('strictly after: a fire time exactly at `from` is not returned', () => {
  assert.equal(
    nextRun('30 8 * * *', d(2026, 12, 24, 8, 30)).getTime(),
    d(2026, 12, 25, 8, 30).getTime(),
  );
});

test('weekday schedule skips the weekend (24 Dec 2026 is a Thursday)', () => {
  // Thu 24 Dec 10:00 -> next weekday 09:30 is Fri 25 Dec.
  assert.equal(
    nextRun('30 9 * * MON-FRI', d(2026, 12, 24, 10, 0)).getTime(),
    d(2026, 12, 25, 9, 30).getTime(),
  );
  // Fri 25 Dec 10:00 -> Mon 28 Dec.
  assert.equal(
    nextRun('30 9 * * MON-FRI', d(2026, 12, 25, 10, 0)).getTime(),
    d(2026, 12, 28, 9, 30).getTime(),
  );
});

test('steps, lists and ranges', () => {
  const runs = nextRuns('*/15 9-10 * * *', 3, d(2026, 12, 24, 9, 7));
  assert.deepEqual(
    runs.map((r) => r.getTime()),
    [d(2026, 12, 24, 9, 15), d(2026, 12, 24, 9, 30), d(2026, 12, 24, 9, 45)].map((x) => x.getTime()),
  );
  assert.equal(
    nextRun('0 9,17 * * *', d(2026, 12, 24, 10, 0)).getTime(),
    d(2026, 12, 24, 17, 0).getTime(),
  );
  // value/step means value-max/step: minutes 5, 25, 45.
  assert.equal(
    nextRun('5/20 * * * *', d(2026, 12, 24, 8, 6)).getTime(),
    d(2026, 12, 24, 8, 25).getTime(),
  );
});

test('month and day names, case-insensitive', () => {
  assert.equal(
    nextRun('0 0 1 jan *', d(2026, 6, 15)).getTime(),
    d(2027, 1, 1).getTime(),
  );
  assert.equal(matches('0 12 * * sun', d(2026, 12, 27, 12, 0)), true); // Sunday
  assert.equal(matches('0 12 * * sun', d(2026, 12, 28, 12, 0)), false); // Monday
});

test('day-of-week 7 is Sunday, same as 0', () => {
  assert.equal(
    nextRun('0 0 * * 7', d(2026, 12, 24)).getTime(),
    nextRun('0 0 * * 0', d(2026, 12, 24)).getTime(),
  );
  assert.equal(nextRun('0 0 * * 7', d(2026, 12, 24)).getTime(), d(2026, 12, 27).getTime());
});

test('both day fields restricted: OR rule (1st of month OR Monday)', () => {
  // From Thu 24 Dec 2026: next Monday is 28 Dec, before 1 Jan.
  assert.equal(
    nextRun('0 0 1 * MON', d(2026, 12, 24)).getTime(),
    d(2026, 12, 28).getTime(),
  );
  // From Tue 29 Dec: 1 Jan (Friday) comes before Monday 4 Jan.
  assert.equal(
    nextRun('0 0 1 * MON', d(2026, 12, 29)).getTime(),
    d(2027, 1, 1).getTime(),
  );
});

test('leap day: Feb 29 found across years', () => {
  assert.equal(
    nextRun('0 0 29 2 *', d(2026, 12, 24)).getTime(),
    d(2028, 2, 29).getTime(),
  );
});

test('impossible schedule returns null instead of looping forever', () => {
  assert.equal(nextRun('0 0 31 2 *', d(2026, 12, 24)), null);
  assert.deepEqual(nextRuns('0 0 31 2 *', 3, d(2026, 12, 24)), []);
});

test('aliases', () => {
  assert.equal(nextRun('@daily', d(2026, 12, 24, 8, 0)).getTime(), d(2026, 12, 25).getTime());
  assert.equal(nextRun('@hourly', d(2026, 12, 24, 8, 30)).getTime(), d(2026, 12, 24, 9, 0).getTime());
  assert.equal(nextRun('@weekly', d(2026, 12, 24)).getTime(), d(2026, 12, 27).getTime());
  assert.equal(nextRun('@monthly', d(2026, 12, 24)).getTime(), d(2027, 1, 1).getTime());
});

test('nextRuns returns count runs in order; count 0 returns []', () => {
  const runs = nextRuns('0 9 * * *', 3, d(2026, 12, 24, 10, 0));
  assert.deepEqual(
    runs.map((r) => r.getDate()),
    [25, 26, 27],
  );
  assert.deepEqual(nextRuns('0 9 * * *', 0), []);
  assert.throws(() => nextRuns('0 9 * * *', -1), /non-negative integer/);
});

test('a parsed schedule can be reused', () => {
  const s = parseCron('30 9 * * MON-FRI');
  assert.equal(nextRun(s, d(2026, 12, 24, 8, 0)).getTime(), d(2026, 12, 24, 9, 30).getTime());
  assert.equal(matches(s, d(2026, 12, 24, 9, 30)), true);
});

test('invalid expressions throw field-specific errors', () => {
  assert.throws(() => parseCron(''), /non-empty/);
  assert.throws(() => parseCron('* * * *'), /5 fields/);
  assert.throws(() => parseCron('60 * * * *'), /minute value 60 is out of range/);
  assert.throws(() => parseCron('* 24 * * *'), /hour value 24 is out of range/);
  assert.throws(() => parseCron('* * * FOO *'), /Invalid month value/);
  assert.throws(() => parseCron('*/0 * * * *'), /Invalid step/);
  assert.throws(() => parseCron('10-5 * * * *'), /after range end/);
  assert.throws(() => parseCron('1,,2 * * * *'), /Empty item/);
  assert.equal(isValidCron('30 9 * * MON-FRI'), true);
  assert.equal(isValidCron('nonsense'), false);
});
