import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  slugify,
  truncate,
  wordCount,
  readingTime,
  stripHtml,
  excerpt,
  initials,
  toTitleCase,
  pluralize,
  maskEmail,
} from './text-tools.js';

test('slugify', () => {
  assert.equal(slugify('Hello, World!'), 'hello-world');
  assert.equal(slugify('Café & Bar — the best!'), 'cafe-and-bar-the-best');
  assert.equal(slugify('  --Already--Slugged--  '), 'already-slugged');
  assert.equal(slugify(''), '');
  assert.equal(slugify('A Very Long Title Here', { maxLength: 10 }), 'a-very-lon');
});

test('truncate', () => {
  assert.equal(truncate('short', 10), 'short');
  assert.equal(truncate('one two three four', 12), 'one two…');
  assert.equal(truncate('one two three four', 12, '...'), 'one two...');
  // No spaces to cut on: hard cut.
  assert.equal(truncate('abcdefghijklmnop', 6), 'abcde…');
  assert.equal(truncate('exactly ten', 12), 'exactly ten');
});

test('wordCount', () => {
  assert.equal(wordCount('Hello world'), 2);
  assert.equal(wordCount('  lots   of   spaces  '), 3);
  assert.equal(wordCount(''), 0);
  assert.equal(wordCount('   '), 0);
  assert.equal(wordCount(null), 0);
});

test('readingTime', () => {
  const words200 = Array(200).fill('word').join(' ');
  assert.equal(readingTime(words200).minutes, 1);
  assert.equal(readingTime(words200).text, '1 min read');
  const words450 = Array(450).fill('word').join(' ');
  assert.equal(readingTime(words450).minutes, 3);
  assert.equal(readingTime('').minutes, 1); // never 0
  assert.equal(readingTime(words200, 100).minutes, 2); // custom speed
});

test('stripHtml and excerpt', () => {
  assert.equal(stripHtml('<p>Hello <strong>world</strong></p>'), 'Hello world');
  assert.equal(stripHtml('no tags here'), 'no tags here');
  assert.equal(
    excerpt('<p>one two three four five</p>', 12),
    'one two…',
  );
  assert.equal(excerpt('short text', 160), 'short text');
});

test('initials', () => {
  assert.equal(initials('Usama Khushnood'), 'UK');
  assert.equal(initials('maryam'), 'M');
  assert.equal(initials('John Ronald Reuel Tolkien'), 'JR');
  assert.equal(initials('John Ronald Reuel Tolkien', 3), 'JRR');
  assert.equal(initials(''), '');
});

test('toTitleCase', () => {
  assert.equal(toTitleCase('hello world'), 'Hello World');
  assert.equal(toTitleCase('vue 3 composable'), 'Vue 3 Composable');
  assert.equal(toTitleCase(''), '');
});

test('pluralize', () => {
  assert.equal(pluralize(1, 'comment'), '1 comment');
  assert.equal(pluralize(5, 'comment'), '5 comments');
  assert.equal(pluralize(0, 'comment'), '0 comments');
  assert.equal(pluralize(2, 'child', 'children'), '2 children');
});

test('maskEmail', () => {
  assert.equal(maskEmail('usama@example.com'), 'u***a@example.com');
  assert.equal(maskEmail('ab@example.com'), 'a@example.com');
  assert.equal(maskEmail('not-an-email'), 'not-an-email');
});
