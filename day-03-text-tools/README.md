# ✂️ Text Tools

A tiny, zero-dependency JavaScript toolkit for the string jobs every project
ends up rewriting: slugs, excerpts, reading time, initials, and more.

## Functions

| Function | What it does | Example |
|---|---|---|
| `slugify(text, { maxLength })` | URL-friendly slug, accents removed | `slugify('Café & Bar')` → `'cafe-and-bar'` |
| `truncate(text, maxLength, suffix?)` | Shorten at a word boundary | `truncate('one two three', 8)` → `'one…'` |
| `wordCount(text)` | Count words | `wordCount('hello world')` → `2` |
| `readingTime(text, wpm?)` | `{ minutes, seconds, text }` | `readingTime(article).text` → `'4 min read'` |
| `stripHtml(html)` | Remove tags, keep the text | `stripHtml('<p>Hi</p>')` → `'Hi'` |
| `excerpt(text, maxLength?)` | Plain-text preview of HTML or text | for meta descriptions and cards |
| `initials(name, max?)` | Initials from a name | `initials('Usama Khushnood')` → `'UK'` |
| `toTitleCase(text)` | Capitalize each word | `toTitleCase('hello world')` → `'Hello World'` |
| `pluralize(count, singular, plural?)` | `1 comment` / `5 comments` | `pluralize(2, 'child', 'children')` → `'2 children'` |
| `maskEmail(email)` | Hide the middle of an email | `maskEmail('usama@example.com')` → `'u***a@example.com'` |

## Usage

ES module — works in Node 16+ and in the browser:

```js
import { slugify, readingTime, excerpt } from './text-tools.js';

slugify('My First Blog Post: Café Reviews & More!');
// 'my-first-blog-post-cafe-reviews-and-more'

readingTime(articleText).text;
// '4 min read'

excerpt('<p>We visited the new café…</p>', 120);
// plain-text preview, at most 120 characters
```

See `example.mjs` for a runnable demo:

```bash
node example.mjs
```

## Tests

```bash
node --test text-tools.test.mjs
```

9 test groups, all passing — no test runner or packages to install.

## Requirements

- Node.js 16+ (uses `String.prototype.replaceAll`-free, plain ES2020 code), or any modern browser.

## License

MIT — use it however you like.
