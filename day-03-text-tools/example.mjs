import {
  slugify,
  truncate,
  wordCount,
  readingTime,
  excerpt,
  initials,
  toTitleCase,
  pluralize,
  maskEmail,
} from './text-tools.js';

const title = 'My First Blog Post: Café Reviews & More!';
console.log('title:    ', title);
console.log('slug:     ', slugify(title));
console.log('excerpt:  ', excerpt('<p>We visited the new café downtown and tried everything on the menu. Here is what we thought…</p>', 60));
console.log('words:    ', wordCount('We visited the new café downtown and tried everything'));
console.log('read time:', readingTime('word '.repeat(450)).text);
console.log('initials: ', initials('Usama Khushnood'));
console.log('titlecase:', toTitleCase('hello from devdrops'));
console.log('comments: ', pluralize(1, 'comment'), '|', pluralize(7, 'comment'));
console.log('email:    ', maskEmail('usama@example.com'));
console.log('truncated:', truncate('A very long sentence that needs shortening for a card preview', 30));
