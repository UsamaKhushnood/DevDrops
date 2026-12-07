/**
 * text-tools — small, zero-dependency string helpers for everyday JS.
 *
 * slugify, truncate, wordCount, readingTime, excerpt, stripHtml,
 * initials, toTitleCase, pluralize, maskEmail.
 *
 * Works in Node and in the browser (ES module). No dependencies.
 */

/**
 * Turn any text into a URL-friendly slug.
 * "Hello, World! Café & Bar" -> "hello-world-cafe-and-bar"
 */
export function slugify(text, { maxLength = 0 } = {}) {
  let slug = String(text ?? '')
    .normalize('NFD') // split accents: é -> e + ́
    .replace(/[\u0300-\u036f]/g, '') // drop the accent marks
    .toLowerCase()
    .replace(/&/g, '-and-')
    .replace(/[^a-z0-9]+/g, '-') // anything not a letter/number -> dash
    .replace(/^-+|-+$/g, '') // trim leading/trailing dashes
    .replace(/-{2,}/g, '-'); // collapse repeated dashes
  if (maxLength > 0 && slug.length > maxLength) {
    slug = slug.slice(0, maxLength).replace(/-+$/, '');
  }
  return slug;
}

/**
 * Shorten text to at most `maxLength` characters.
 * Cuts at the last space before the limit so words stay whole,
 * and appends `suffix` (default "…"). Short text is returned unchanged.
 */
export function truncate(text, maxLength, suffix = '…') {
  const str = String(text ?? '');
  if (str.length <= maxLength) return str;
  const cut = str.slice(0, maxLength - suffix.length);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > 0 ? cut.slice(0, lastSpace) : cut) + suffix;
}

/** Count the words in a string. "Hello  world" -> 2. */
export function wordCount(text) {
  const str = String(text ?? '').trim();
  if (!str) return 0;
  return str.split(/\s+/).length;
}

/**
 * Estimate reading time. Returns { minutes, seconds, text }.
 * text is a friendly label like "1 min read" or "4 min read".
 */
export function readingTime(text, wordsPerMinute = 200) {
  const words = wordCount(text);
  const minutes = Math.max(1, Math.ceil(words / wordsPerMinute));
  const seconds = Math.round((words / wordsPerMinute) * 60);
  return {
    minutes,
    seconds,
    text: `${minutes} min read`,
  };
}

/** Remove HTML tags, leaving plain text. */
export function stripHtml(html) {
  return String(html ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Plain-text excerpt of HTML or text, at most `maxLength` characters.
 * Handy for meta descriptions and card previews.
 */
export function excerpt(text, maxLength = 160) {
  return truncate(stripHtml(text), maxLength);
}

/**
 * Initials from a name. "Usama Khushnood" -> "UK".
 * `max` caps how many initials are returned (default 2).
 */
export function initials(name, max = 2) {
  return String(name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, max)
    .map((part) => part[0].toUpperCase())
    .join('');
}

/** "hello world" -> "Hello World". Leaves the rest of each word as-is. */
export function toTitleCase(text) {
  return String(text ?? '').replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/** "1 comment" / "5 comments" — pass the plural form or let it add "s". */
export function pluralize(count, singular, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

/** "usama@example.com" -> "u***a@example.com". Short names stay mostly hidden. */
export function maskEmail(email) {
  const [local = '', domain = ''] = String(email ?? '').split('@');
  if (!local || !domain) return String(email ?? '');
  const visible = local.length <= 2 ? local[0] : `${local[0]}${'*'.repeat(local.length - 2)}${local.slice(-1)}`;
  return `${visible}@${domain}`;
}
