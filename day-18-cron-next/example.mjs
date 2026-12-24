// Run with: node example.mjs
import { nextRuns, isValidCron } from './cronNext.js';

const jobs = [
  ['Weekday standup reminder', '30 9 * * MON-FRI'],
  ['Database backup', '0 2 * * *'],
  ['Every 15 minutes health check', '*/15 * * * *'],
  ['Monthly invoice run', '0 6 1 * *'],
  ['Leap-day special', '0 0 29 2 *'],
];

for (const [name, expression] of jobs) {
  console.log(`${name}  (${expression})  valid: ${isValidCron(expression)}`);
  for (const run of nextRuns(expression, 3)) {
    console.log(`  next: ${run.toLocaleString()}`);
  }
}
