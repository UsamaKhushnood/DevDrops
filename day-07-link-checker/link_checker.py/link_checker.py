#!/usr/bin/env python3
"""Link Checker — find broken links in a list of URLs or across a whole site.

Stdlib only, no install needed. Give it URLs directly, a file of URLs,
or a start page to crawl (same-origin pages only, every link found on
those pages gets checked, including external ones).

Usage:
    python link_checker.py https://example.com https://example.com/about
    python link_checker.py --file urls.txt
    python link_checker.py --crawl https://example.com --max-depth 2
    python link_checker.py --crawl https://example.com --json report.json --exit-code

Exit code is 0 unless --exit-code is given and a broken link is found.
"""

import argparse
import concurrent.futures
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from urllib.parse import urljoin, urlparse

__version__ = "1.0.0"

USER_AGENT = "LinkChecker/1.0 (+https://github.com/UsamaKhushnood/DevDrops)"

SKIPPABLE_SCHEMES = ("mailto:", "tel:", "javascript:", "data:", "#")


def strip_fragment(url):
    """Remove the #fragment part of a URL (fragments are never sent)."""
    return urllib.parse.urldefrag(url)[0]


def is_http_url(url):
    return urlparse(url).scheme in ("http", "https")


def is_skippable(url):
    """True for links a checker should never request: mailto, tel, anchors."""
    lowered = url.strip().lower()
    return (
        not lowered
        or lowered.startswith(SKIPPABLE_SCHEMES)
    )


class _LinkExtractor(HTMLParser):
    """Collects href/src values from a, link, img, script and iframe tags."""

    TAGS = {"a": "href", "link": "href", "img": "src",
            "script": "src", "iframe": "src"}

    def __init__(self):
        super().__init__()
        self.links = []

    def handle_starttag(self, tag, attrs):
        attr = self.TAGS.get(tag)
        if not attr:
            return
        for name, value in attrs:
            if name == attr and value:
                self.links.append(value)


def extract_links(html, base_url):
    """Return the sorted, de-duplicated http(s) links found in *html*.

    Relative links are resolved against *base_url*, fragments are
    stripped, and mailto:/tel:/javascript:/anchor-only links are dropped.
    """
    parser = _LinkExtractor()
    parser.feed(html)
    found = set()
    for raw in parser.links:
        if is_skippable(raw):
            continue
        absolute = strip_fragment(urljoin(base_url, raw))
        if is_http_url(absolute):
            found.add(absolute)
    return sorted(found)


def check_url(url, timeout=10):
    """Check one URL. Returns a result dict.

    Tries HEAD first (cheap), falls back to GET when the server refuses
    HEAD (405/501). Redirects are followed; the final URL is reported.
    Network failures are reported as errors, never raised.
    """
    result = {"url": url, "status": None, "final_url": url,
              "error": None, "redirected": False}
    for method in ("HEAD", "GET"):
        request = urllib.request.Request(
            url, method=method, headers={"User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                result["status"] = response.status
                result["final_url"] = response.geturl()
                result["redirected"] = response.geturl() != url
                # Read a little so the connection can close cleanly.
                response.read(1)
                return result
        except urllib.error.HTTPError as exc:
            if exc.code in (405, 501) and method == "HEAD":
                continue  # Server won't do HEAD — retry with GET.
            result["status"] = exc.code
            result["final_url"] = exc.geturl()
            result["redirected"] = exc.geturl() != url
            return result
        except urllib.error.URLError as exc:
            result["error"] = str(exc.reason)
            return result
        except (TimeoutError, OSError) as exc:
            result["error"] = str(exc)
            return result
    result["error"] = "HEAD and GET both refused"
    return result


def is_broken(result):
    """A link is broken when it errored or returned HTTP 400+."""
    return result["error"] is not None or (
        result["status"] is not None and result["status"] >= 400)


def check_urls(urls, timeout=10, workers=10):
    """Check many URLs in parallel. Returns results in input order."""
    unique = sorted(set(strip_fragment(u) for u in urls if is_http_url(u)))
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
        results = list(pool.map(
            lambda u: check_url(u, timeout=timeout), unique))
    return results


def _fetch_page(url, timeout=10):
    """Fetch a page's HTML, or return None when it can't be fetched."""
    request = urllib.request.Request(
        url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            content_type = response.headers.get_content_type()
            if content_type != "text/html":
                return None
            charset = response.headers.get_content_charset() or "utf-8"
            return response.read().decode(charset, errors="replace")
    except (urllib.error.URLError, urllib.error.HTTPError,
            TimeoutError, OSError, UnicodeDecodeError):
        return None


def crawl(start_url, max_depth=2, timeout=10, workers=10):
    """Crawl same-origin pages from *start_url* and check every link found.

    Only pages on the start URL's origin are fetched (and only up to
    *max_depth* hops out). Every link discovered — same-origin or not —
    is checked. Returns the list of check results.
    """
    origin = urlparse(start_url).netloc
    seen_pages = {strip_fragment(start_url)}
    frontier = [(strip_fragment(start_url), 0)]
    discovered = set()

    while frontier:
        page_url, depth = frontier.pop(0)
        html = _fetch_page(page_url, timeout=timeout)
        if html is None:
            continue
        for link in extract_links(html, page_url):
            discovered.add(link)
            if (depth < max_depth
                    and urlparse(link).netloc == origin
                    and link not in seen_pages):
                seen_pages.add(link)
                frontier.append((link, depth + 1))

    return check_urls(sorted(discovered), timeout=timeout, workers=workers)


def summarize(results):
    """Count results by outcome."""
    summary = {"total": len(results), "ok": 0, "redirected": 0,
               "broken": 0, "errors": 0}
    for result in results:
        if result["error"] is not None:
            summary["errors"] += 1
            summary["broken"] += 1
        elif result["status"] is not None and result["status"] >= 400:
            summary["broken"] += 1
        elif result["redirected"]:
            summary["redirected"] += 1
            summary["ok"] += 1
        else:
            summary["ok"] += 1
    return summary


def format_result(result):
    """One human-readable line per checked link."""
    if result["error"] is not None:
        return f"ERROR   {result['url']}  ({result['error']})"
    if result["status"] is not None and result["status"] >= 400:
        return f"BROKEN  {result['status']}  {result['url']}"
    if result["redirected"]:
        return (f"REDIRECT {result['status']}  {result['url']}"
                f"  -> {result['final_url']}")
    return f"OK      {result['status']}  {result['url']}"


def build_parser():
    parser = argparse.ArgumentParser(
        description="Find broken links in a URL list or across a site.")
    parser.add_argument("urls", nargs="*", help="URLs to check")
    parser.add_argument("--file", "-f", metavar="PATH",
                        help="file with one URL per line (lines starting "
                             "with # are ignored)")
    parser.add_argument("--crawl", action="store_true",
                        help="crawl same-origin pages from the first URL "
                             "and check every link found")
    parser.add_argument("--max-depth", type=int, default=2,
                        help="crawl depth when --crawl is used (default: 2)")
    parser.add_argument("--timeout", type=float, default=10,
                        help="seconds to wait per request (default: 10)")
    parser.add_argument("--workers", type=int, default=10,
                        help="parallel requests (default: 10)")
    parser.add_argument("--json", metavar="PATH",
                        help="also write a JSON report to this file")
    parser.add_argument("--exit-code", action="store_true",
                        help="exit 1 when any broken link is found "
                             "(for CI)")
    parser.add_argument("--version", action="version",
                        version=f"%(prog)s {__version__}")
    return parser


def main(argv=None):
    args = build_parser().parse_args(argv)

    urls = list(args.urls)
    if args.file:
        with open(args.file, encoding="utf-8") as handle:
            for line in handle:
                line = line.strip()
                if line and not line.startswith("#"):
                    urls.append(line)
    urls = [u for u in urls if is_http_url(strip_fragment(u))]
    if not urls:
        print("Nothing to check: give URLs, --file, or --crawl a start URL.",
              file=sys.stderr)
        return 2

    if args.crawl:
        results = crawl(urls[0], max_depth=args.max_depth,
                        timeout=args.timeout, workers=args.workers)
    else:
        results = check_urls(urls, timeout=args.timeout,
                             workers=args.workers)

    for result in results:
        print(format_result(result))

    summary = summarize(results)
    print(f"\nChecked {summary['total']} link(s): "
          f"{summary['ok']} ok, {summary['redirected']} redirected, "
          f"{summary['broken']} broken ({summary['errors']} errors)")

    if args.json:
        report = {"summary": summary, "results": results}
        with open(args.json, "w", encoding="utf-8") as handle:
            json.dump(report, handle, indent=2)
        print(f"Report written to {args.json}")

    if args.exit_code and summary["broken"]:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
