#!/usr/bin/env python3
"""md-toc — generate or update a table of contents in a Markdown file.

Reads a Markdown file, collects its headings, and writes a table of
contents between ``<!-- toc -->`` and ``<!-- /toc -->`` markers.

Usage:
    python3 md_toc.py README.md            # insert/update TOC in place
    python3 md_toc.py README.md --stdout    # print the TOC instead
    python3 md_toc.py README.md --check     # exit 1 if the TOC is stale
    python3 md_toc.py README.md --max-depth 2

Behaviour:
- Headings inside fenced code blocks are ignored.
- Anchors follow GitHub's style: lowercase, spaces become hyphens,
  punctuation is dropped, duplicates get ``-1``, ``-2``, ...
- If the file has no TOC markers, the TOC block is inserted right after
  the first level-1 heading (or at the top of the file if there is none).
- ``--check`` is handy in CI: it fails when the TOC is out of date.
"""

import argparse
import re
import sys
from pathlib import Path

TOC_START = "<!-- toc -->"
TOC_END = "<!-- /toc -->"

HEADING_RE = re.compile(r"^(#{1,6})\s+(.+?)\s*#*\s*$")
FENCE_RE = re.compile(r"^\s*(```|~~~)")


def slugify(text: str) -> str:
    """Turn heading text into a GitHub-style anchor slug."""
    text = text.strip().lower()
    text = re.sub(r"[^\w\s-]", "", text)  # drop punctuation
    text = re.sub(r"\s+", "-", text)       # spaces -> hyphens
    return text


def plain_text(title: str) -> str:
    """Strip inline Markdown from a heading for display/slugging."""
    title = re.sub(r"!\[([^\]]*)\]\([^)]*\)", r"\1", title)  # images
    title = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", title)   # links
    title = re.sub(r"[*_`]+", "", title)                     # emphasis/code
    return title.strip()


def extract_headings(lines, max_depth: int = 3):
    """Return a list of (level, title, anchor) for headings in lines.

    Headings inside fenced code blocks are skipped.
    """
    headings = []
    seen: dict[str, int] = {}
    in_fence = False

    for line in lines:
        stripped = line.rstrip("\n")
        if FENCE_RE.match(stripped):
            in_fence = not in_fence
            continue
        if in_fence:
            continue
        match = HEADING_RE.match(stripped)
        if not match:
            continue
        level = len(match.group(1))
        if level > max_depth:
            continue
        title = plain_text(match.group(2))
        if not title:
            continue
        base = slugify(title)
        count = seen.get(base, 0)
        seen[base] = count + 1
        anchor = base if count == 0 else f"{base}-{count}"
        headings.append((level, title, anchor))

    return headings


def build_toc(headings) -> list[str]:
    """Render headings as a Markdown bullet list."""
    toc = []
    for level, title, anchor in headings:
        indent = "  " * (level - 1)
        toc.append(f"{indent}- [{title}](#{anchor})")
    return toc


def render_toc_block(headings) -> list[str]:
    """Render the full TOC block, markers included."""
    return [TOC_START, *build_toc(headings), TOC_END]


def update_lines(lines, max_depth: int = 3):
    """Return the file's lines with a fresh TOC inserted/updated."""
    headings = extract_headings(lines, max_depth)
    toc_block = render_toc_block(headings)

    try:
        start = next(i for i, l in enumerate(lines) if l.strip() == TOC_START)
        end = next(i for i, l in enumerate(lines) if l.strip() == TOC_END)
    except StopIteration:
        start = end = None

    if start is not None and end is not None and end > start:
        # Replace the existing TOC block in place.
        return lines[:start] + [t + "\n" for t in toc_block] + lines[end + 1:]

    # No markers: insert after the first H1, or at the top of the file.
    for i, line in enumerate(lines):
        if line.startswith("# "):
            rest = lines[i + 1 :]
            # Avoid a double blank line when the next line is already blank.
            spacer = [] if rest and rest[0].strip() == "" else ["\n"]
            return (
                lines[: i + 1]
                + ["\n"]
                + [t + "\n" for t in toc_block]
                + spacer
                + rest
            )
    return [t + "\n" for t in toc_block] + ["\n"] + lines


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(
        description="Generate or update a table of contents in a Markdown file."
    )
    parser.add_argument("file", type=Path, help="Markdown file to process")
    parser.add_argument(
        "--max-depth",
        type=int,
        default=3,
        help="deepest heading level to include (default: 3)",
    )
    parser.add_argument(
        "--stdout", action="store_true", help="print the TOC instead of editing the file"
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="exit 1 if the TOC in the file is out of date",
    )
    args = parser.parse_args(argv)

    if not args.file.is_file():
        print(f"md-toc: no such file: {args.file}", file=sys.stderr)
        return 2
    if args.max_depth < 1 or args.max_depth > 6:
        print("md-toc: --max-depth must be between 1 and 6", file=sys.stderr)
        return 2

    lines = args.file.read_text(encoding="utf-8").splitlines(keepends=True)

    if args.stdout:
        headings = extract_headings(lines, args.max_depth)
        print("\n".join(build_toc(headings)))
        return 0

    updated = update_lines(lines, args.max_depth)

    if args.check:
        if updated != lines:
            print(f"md-toc: TOC in {args.file} is out of date", file=sys.stderr)
            return 1
        print(f"md-toc: TOC in {args.file} is up to date")
        return 0

    args.file.write_text("".join(updated), encoding="utf-8")
    print(f"md-toc: updated TOC in {args.file}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
