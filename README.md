# 💧 DevDrops

One small, finished dev tool every day — built in public.

## The idea

Every day, one small thing. A Python script, a Vue composable, a Laravel helper, an AI demo — small, finished, documented, and working. No half-done projects, no empty commits.

## Drops

| Day | Date | Drop | What it does |
|-----|------|------|--------------|
| 01 | 2026-12-05 | [Folder Organizer](day-01-folder-organizer/) | Python CLI that tidies any folder by file type, with dry-run and undo |
| 02 | 2026-12-06 | [useLocalStorage](day-02-use-local-storage/) | Vue 3 composable that syncs a ref with localStorage, with cross-tab sync and SSR safety |
| 03 | 2026-12-07 | [Text Tools](day-03-text-tools/) | Zero-dependency JavaScript string toolkit: slugs, excerpts, reading time, initials and more |
| 04 | 2026-12-08 | [md-toc](day-04-md-toc/) | Python CLI that generates or updates a Markdown table of contents, with GitHub-style anchors and a CI-friendly --check mode |
| 05 | 2026-12-09 | [Money Helper](day-05-money-helper/) | Dependency-free PHP/Laravel helper that formats, parses and converts money in PKR, USD, CAD, AED and more |
| 06 | 2026-12-10 | [Toast Notifications](day-06-toast-notifications/) | Dependency-free CSS/JS toast notifications with types, titles, hover-pause timer, progress bar and a max-toast cap |
| 07 | 2026-12-11 | [Link Checker](day-07-link-checker/) | Python CLI that finds broken links in a URL list or by crawling a site, with redirects, JSON reports and a CI-friendly exit code |
| 08 | 2026-12-12 | [usePagination](day-08-use-pagination/) | Vue 3 composable for client-side pagination: page clamping when lists shrink, page-size anchoring and ellipsis page numbers |
| 09 | 2026-12-13 | [Agent Loop](day-09-agent-loop/) | Tiny tool-using AI agent loop in stdlib Python: pluggable model, error-as-observation recovery, step budget and an OpenAI-compatible adapter |
| 10 | 2026-12-14 | [Business Days](day-10-business-days/) | Dependency-free PHP/Laravel helper for business-day arithmetic: add/subtract working days, count between dates, configurable weekend and holidays |
| 11 | 2026-12-15 | [Retry Helper](day-11-retry-helper/) | Zero-dependency JavaScript retry helper with exponential backoff, jitter, abort support and a composable timeout |
| 12 | 2026-12-16 | [env-doctor](day-12-env-doctor/) | Python CLI that lints a .env file against .env.example — missing/duplicate keys, placeholders, quoting traps — without ever printing secret values |
| 13 | 2026-12-18 | [useClipboard](day-13-use-clipboard/) | Vue 3 composable for copy-to-clipboard buttons: async Clipboard API with legacy textarea fallback, self-resetting copied flag and error state |
| 14 | 2026-12-20 | [TOTP Helper](day-14-totp-helper/) | Dependency-free PHP/Laravel helper for authenticator-app 2FA codes (RFC 6238): secret generation, otpauth QR URI, constant-time verify with clock-drift window |
| 15 | 2026-12-21 | [Modal Dialog](day-15-modal-dialog/) | Dependency-free accessible modal dialog: focus trap, Escape/backdrop close, scroll lock, focus return, and a promise-based confirm dialog |
| 16 | 2026-12-22 | [dup-finder](day-16-dup-finder/) | Stdlib Python CLI that finds duplicate files by SHA-256 content hash (size-grouped for speed), with reclaimable-space report, JSON mode and a dry-run-first --delete that always keeps one copy |
| 17 | 2026-12-23 | [useDebounce](day-17-use-debounce/) | Vue 3 debounce composables: useDebounceFn and a settled-value useDebouncedValue ref, with leading/trailing edges, maxWait, cancel/flush/pending and auto-cancel on unmount |
| 18 | 2026-12-24 | [cron-next](day-18-cron-next/) | Zero-dependency JavaScript cron parser: next-run calculation with steps, lists, ranges, JAN-DEC/SUN-SAT names, @daily-style aliases, the day-of-month/day-of-week OR rule and leap-year handling |
| 19 | 2026-12-25 | [Humanize](day-19-humanize/) | Dependency-free PHP/Laravel helper for human-readable labels: file sizes (KB/MiB), durations, relative time, ordinals, compact counts and natural-language lists |
| 20 | 2026-12-26 | [csv-cleaner](day-20-csv-cleaner/) | Stdlib Python CLI that tidies messy CSV exports: snake_case headers, trimmed cells, empty/duplicate rows dropped, optional empty-column drop and numeric-aware sort, delimiter sniffing and a JSON stats report |

## Rules

1. **Small** — one focused tool, not a framework.
2. **Finished** — working code, tested, with a README.
3. **Daily** — a new drop every day.

Built by [Usama Khushnood](https://github.com/UsamaKhushnood).
