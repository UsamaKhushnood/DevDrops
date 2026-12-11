# 🔗 Link Checker

Find broken links in a list of URLs — or crawl a whole site and check
every link it contains. No install, no dependencies, just Python 3.

## What it does

- Checks any list of URLs (arguments or a file, one per line)
- Crawls a site from a start page (`--crawl`) — same-origin pages only,
  up to a depth you choose — and checks every link found, external ones
  included
- Follows redirects and reports where they land
- Retries with GET when a server refuses HEAD requests
- Skips `mailto:`, `tel:`, `javascript:` and anchor-only links
- Checks links in parallel, so a big list finishes fast
- Writes a JSON report (`--json`) and can exit non-zero on broken links
  (`--exit-code`), so it works in CI

## Usage

```bash
# Check a few URLs
python link_checker.py https://example.com https://example.com/about

# Check every URL in a file (lines starting with # are ignored)
python link_checker.py --file urls.txt

# Crawl a site two pages deep and check every link found
python link_checker.py --crawl https://example.com --max-depth 2

# Write a JSON report and fail the build on broken links (CI)
python link_checker.py --crawl https://example.com --json report.json --exit-code
```

Example output:

```
BROKEN  404  https://example.com/deleted
OK      200  https://example.com/about
REDIRECT 301  https://example.com/old  -> https://example.com/new

Checked 3 link(s): 2 ok, 1 redirected, 1 broken (0 errors)
```

## Options

| Flag | Default | What it does |
|---|---|---|
| `--file PATH` | — | Read URLs from a file, one per line |
| `--crawl` | off | Crawl same-origin pages from the first URL |
| `--max-depth N` | 2 | How many hops out the crawl goes |
| `--timeout SECONDS` | 10 | Seconds to wait per request |
| `--workers N` | 10 | Parallel requests |
| `--json PATH` | — | Also write a JSON report to this file |
| `--exit-code` | off | Exit 1 when any broken link is found |

## How it reports a link

| Label | Meaning |
|---|---|
| `OK` | Responded with HTTP 2xx/3xx |
| `REDIRECT` | Redirected somewhere else (the final URL is shown) |
| `BROKEN` | HTTP 400 or above |
| `ERROR` | Couldn't connect at all (DNS failure, timeout, refused) |

## Try it

```bash
python example.py
```

Spins up a tiny demo site on localhost and crawls it — one good link,
one redirect, one 404 — so you can see the output without the internet.

## Tests

```bash
python -m unittest test_link_checker -v
```

15 tests, all against a local HTTP server — no internet needed. They cover
link extraction and filtering, HEAD→GET fallback, redirects, connection
errors, de-duplication, crawl depth, and the CLI (`--file`, `--json`,
`--exit-code`).

## Requirements

Python 3.8+ (standard library only).
