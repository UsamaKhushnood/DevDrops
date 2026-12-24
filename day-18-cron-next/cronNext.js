// cronNext.js — parse a 5-field cron expression and compute when it runs next.
// Zero dependencies. Works in Node and the browser (ES module).
//
//   minute  hour  day-of-month  month  day-of-week
//   0-59    0-23  1-31          1-12   0-7 (0 and 7 = Sunday)
//
// Supported syntax per field: *  */step  value  low-high  low-high/step
// value/step (means value-max/step), comma lists of any of those, and the
// names JAN-DEC / SUN-SAT (case-insensitive). Aliases: @yearly @annually
// @monthly @weekly @daily @midnight @hourly.
//
// Day rule (standard cron): when BOTH day-of-month and day-of-week are
// restricted (neither is exactly "*"), a day matches if EITHER field
// matches. When one of them is "*", the other alone decides.
//
// Times are local time, like system cron. nextRun() searches up to
// ~5 years ahead, so impossible schedules (e.g. "0 0 31 2 *") return null
// instead of looping forever.

const MONTH_NAMES = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};
const DOW_NAMES = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

const ALIASES = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *',
};

const FIELDS = [
  { name: 'minute', min: 0, max: 59 },
  { name: 'hour', min: 0, max: 23 },
  { name: 'day-of-month', min: 1, max: 31 },
  { name: 'month', min: 1, max: 12, names: MONTH_NAMES },
  { name: 'day-of-week', min: 0, max: 7, names: DOW_NAMES },
];

function parseValue(token, field) {
  const named = field.names?.[token.toLowerCase()];
  if (named !== undefined) return named;
  if (!/^\d+$/.test(token)) {
    throw new Error(`Invalid ${field.name} value: "${token}"`);
  }
  const value = Number(token);
  if (value < field.min || value > field.max) {
    throw new Error(
      `${field.name} value ${value} is out of range ${field.min}-${field.max}`,
    );
  }
  return value;
}

function parseField(text, field) {
  const values = new Set();
  for (const part of text.split(',')) {
    if (part === '') throw new Error(`Empty item in ${field.name} field: "${text}"`);
    const [rangePart, stepPart, ...extra] = part.split('/');
    if (extra.length > 0) throw new Error(`Invalid ${field.name} field: "${part}"`);

    let step = 1;
    if (stepPart !== undefined) {
      if (!/^\d+$/.test(stepPart) || Number(stepPart) === 0) {
        throw new Error(`Invalid step in ${field.name} field: "${part}"`);
      }
      step = Number(stepPart);
    }

    let low;
    let high;
    if (rangePart === '*') {
      low = field.min;
      high = field.max;
    } else if (rangePart.includes('-')) {
      const [a, b, ...rest] = rangePart.split('-');
      if (rest.length > 0 || a === '' || b === '') {
        throw new Error(`Invalid range in ${field.name} field: "${part}"`);
      }
      low = parseValue(a, field);
      high = parseValue(b, field);
      if (low > high) {
        throw new Error(
          `Range start ${low} is after range end ${high} in ${field.name} field: "${part}"`,
        );
      }
    } else {
      low = parseValue(rangePart, field);
      // "5/15" means 5-max every 15; a bare "5" is just 5.
      high = stepPart !== undefined ? field.max : low;
    }

    for (let v = low; v <= high; v += step) {
      // Day-of-week 7 is Sunday, same as 0.
      values.add(field.name === 'day-of-week' && v === 7 ? 0 : v);
    }
  }
  return values;
}

/**
 * Parse a cron expression into a schedule object.
 * Throws an Error with a field-specific message on invalid input.
 *
 * @param {string} expression e.g. "30 9 * * MON-FRI" or "@daily"
 * @returns {{expression: string, minutes: Set<number>, hours: Set<number>,
 *   daysOfMonth: Set<number>, months: Set<number>, daysOfWeek: Set<number>,
 *   domRestricted: boolean, dowRestricted: boolean}}
 */
export function parseCron(expression) {
  if (typeof expression !== 'string' || expression.trim() === '') {
    throw new Error('Cron expression must be a non-empty string');
  }
  const expanded = ALIASES[expression.trim().toLowerCase()] ?? expression.trim();
  const parts = expanded.split(/\s+/);
  if (parts.length !== 5) {
    throw new Error(
      `Cron expression must have 5 fields (minute hour day-of-month month day-of-week), got ${parts.length}: "${expression}"`,
    );
  }
  const [minutes, hours, daysOfMonth, months, daysOfWeek] = parts.map(
    (part, i) => parseField(part, FIELDS[i]),
  );
  return {
    expression: expanded,
    minutes,
    hours,
    daysOfMonth,
    months,
    daysOfWeek,
    domRestricted: parts[2] !== '*',
    dowRestricted: parts[4] !== '*',
  };
}

function asSchedule(expressionOrSchedule) {
  return typeof expressionOrSchedule === 'string'
    ? parseCron(expressionOrSchedule)
    : expressionOrSchedule;
}

/** Does the schedule fire at this exact minute? Seconds are ignored. */
export function matches(expressionOrSchedule, date) {
  const s = asSchedule(expressionOrSchedule);
  if (!s.minutes.has(date.getMinutes())) return false;
  if (!s.hours.has(date.getHours())) return false;
  if (!s.months.has(date.getMonth() + 1)) return false;
  const domMatch = s.daysOfMonth.has(date.getDate());
  const dowMatch = s.daysOfWeek.has(date.getDay());
  if (s.domRestricted && s.dowRestricted) return domMatch || dowMatch;
  if (s.domRestricted) return domMatch;
  if (s.dowRestricted) return dowMatch;
  return true;
}

const SEARCH_LIMIT_MINUTES = 5 * 366 * 24 * 60; // ~5 years, covers Feb 29 cycles

/**
 * The next time the schedule fires, strictly after `from`.
 * @param {string|object} expressionOrSchedule
 * @param {Date} [from] defaults to now
 * @returns {Date|null} null if it never fires within ~5 years
 */
export function nextRun(expressionOrSchedule, from = new Date()) {
  const s = asSchedule(expressionOrSchedule);
  const candidate = new Date(from);
  candidate.setSeconds(0, 0);
  candidate.setMinutes(candidate.getMinutes() + 1);
  for (let i = 0; i < SEARCH_LIMIT_MINUTES; i++) {
    if (matches(s, candidate)) return candidate;
    candidate.setMinutes(candidate.getMinutes() + 1);
  }
  return null;
}

/**
 * The next `count` fire times, strictly after `from`.
 * Stops early (shorter array) if the schedule stops firing.
 */
export function nextRuns(expressionOrSchedule, count = 5, from = new Date()) {
  if (!Number.isInteger(count) || count < 0) {
    throw new Error(`count must be a non-negative integer, got ${count}`);
  }
  const s = asSchedule(expressionOrSchedule);
  const runs = [];
  let cursor = from;
  while (runs.length < count) {
    const next = nextRun(s, cursor);
    if (next === null) break;
    runs.push(next);
    cursor = next;
  }
  return runs;
}

/** True if the expression parses. Never throws. */
export function isValidCron(expression) {
  try {
    parseCron(expression);
    return true;
  } catch {
    return false;
  }
}
