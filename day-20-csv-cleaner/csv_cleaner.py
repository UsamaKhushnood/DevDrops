#!/usr/bin/env python3
"""csv-cleaner — tidy a messy CSV file with zero dependencies.

Normalizes headers to snake_case, trims cell whitespace, drops fully
empty rows, removes exact duplicate rows, and can drop all-empty
columns and sort by a column. Prints a small stats report so you can
see exactly what changed.

Usage:
    python3 csv_cleaner.py messy.csv -o clean.csv
    python3 csv_cleaner.py messy.csv --drop-empty-cols --sort-by name
    cat messy.csv | python3 csv_cleaner.py - > clean.csv
"""

from __future__ import annotations

import argparse
import csv
import json
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path


@dataclass
class CleanStats:
    rows_in: int = 0
    rows_out: int = 0
    empty_rows_dropped: int = 0
    duplicate_rows_dropped: int = 0
    empty_columns_dropped: list[str] = field(default_factory=list)
    headers_renamed: dict[str, str] = field(default_factory=dict)

    def as_dict(self) -> dict:
        return {
            "rows_in": self.rows_in,
            "rows_out": self.rows_out,
            "empty_rows_dropped": self.empty_rows_dropped,
            "duplicate_rows_dropped": self.duplicate_rows_dropped,
            "empty_columns_dropped": self.empty_columns_dropped,
            "headers_renamed": self.headers_renamed,
        }


def normalize_header(raw: str, index: int) -> str:
    """' First Name! ' -> 'first_name'; '' -> 'column_3' (1-based)."""
    name = re.sub(r"[^0-9a-z]+", "_", raw.strip().lower()).strip("_")
    if not name:
        return f"column_{index + 1}"
    if name[0].isdigit():
        name = f"col_{name}"
    return name


def normalize_headers(raw_headers: list[str]) -> list[str]:
    """Normalize every header, suffixing collisions: name, name_2, name_3."""
    seen: dict[str, int] = {}
    out: list[str] = []
    for i, raw in enumerate(raw_headers):
        base = normalize_header(raw, i)
        count = seen.get(base, 0) + 1
        seen[base] = count
        out.append(base if count == 1 else f"{base}_{count}")
    return out


def clean(
    raw_headers: list[str],
    raw_rows: list[list[str]],
    *,
    dedupe: bool = True,
    drop_empty_cols: bool = False,
    sort_by: str | None = None,
) -> tuple[list[str], list[list[str]], CleanStats]:
    """Clean parsed CSV data. Pure function — no I/O, easy to test."""
    stats = CleanStats(rows_in=len(raw_rows))
    headers = normalize_headers(raw_headers)
    stats.headers_renamed = {
        raw: new for raw, new in zip(raw_headers, headers) if raw != new
    }
    width = len(headers)

    rows: list[list[str]] = []
    seen_rows: set[tuple[str, ...]] = set()
    for raw in raw_rows:
        # Pad short rows, trim long ones, strip every cell.
        cells = [c.strip() for c in (raw + [""] * width)[:width]]
        if not any(cells):
            stats.empty_rows_dropped += 1
            continue
        key = tuple(cells)
        if dedupe and key in seen_rows:
            stats.duplicate_rows_dropped += 1
            continue
        seen_rows.add(key)
        rows.append(cells)

    if drop_empty_cols and rows:
        keep = [i for i in range(width) if any(r[i] for r in rows)]
        stats.empty_columns_dropped = [
            headers[i] for i in range(width) if i not in keep
        ]
        headers = [headers[i] for i in keep]
        rows = [[r[i] for i in keep] for r in rows]

    if sort_by is not None:
        if sort_by not in headers:
            raise ValueError(
                f"sort column {sort_by!r} not in headers {headers}"
            )
        idx = headers.index(sort_by)
        rows.sort(key=lambda r: _sort_key(r[idx]))

    stats.rows_out = len(rows)
    return headers, rows, stats


def _sort_key(value: str) -> tuple[int, float, str]:
    """Numbers sort numerically and before text; blanks go last."""
    if value == "":
        return (2, 0.0, "")
    try:
        return (0, float(value.replace(",", "")), "")
    except ValueError:
        return (1, 0.0, value.lower())


def sniff_delimiter(sample: str) -> str:
    try:
        return csv.Sniffer().sniff(sample, delimiters=",;\t|").delimiter
    except csv.Error:
        return ","


def read_csv(text: str, delimiter: str | None = None):
    if delimiter is None:
        delimiter = sniff_delimiter(text[:8192])
    reader = csv.reader(text.splitlines(), delimiter=delimiter)
    rows = list(reader)
    if not rows:
        return [], []
    return rows[0], rows[1:]


def write_csv(headers: list[str], rows: list[list[str]], out) -> None:
    writer = csv.writer(out, lineterminator="\n")
    writer.writerow(headers)
    writer.writerows(rows)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="csv-cleaner",
        description="Normalize headers, trim cells, drop empty/duplicate rows.",
    )
    parser.add_argument("input", help="input CSV path, or - for stdin")
    parser.add_argument("-o", "--output", help="output path (default: stdout)")
    parser.add_argument("--delimiter", help="force delimiter (default: sniff)")
    parser.add_argument(
        "--no-dedupe", action="store_true", help="keep duplicate rows"
    )
    parser.add_argument(
        "--drop-empty-cols",
        action="store_true",
        help="drop columns that are empty in every row",
    )
    parser.add_argument(
        "--sort-by", metavar="COLUMN", help="sort by normalized column name"
    )
    parser.add_argument(
        "--stats",
        action="store_true",
        help="print a JSON stats report to stderr",
    )
    args = parser.parse_args(argv)

    if args.input == "-":
        text = sys.stdin.read()
    else:
        try:
            text = Path(args.input).read_text(encoding="utf-8-sig")
        except OSError as exc:
            print(f"csv-cleaner: {exc}", file=sys.stderr)
            return 1

    raw_headers, raw_rows = read_csv(text, args.delimiter)
    if not raw_headers:
        print("csv-cleaner: input is empty", file=sys.stderr)
        return 1

    try:
        headers, rows, stats = clean(
            raw_headers,
            raw_rows,
            dedupe=not args.no_dedupe,
            drop_empty_cols=args.drop_empty_cols,
            sort_by=args.sort_by,
        )
    except ValueError as exc:
        print(f"csv-cleaner: {exc}", file=sys.stderr)
        return 2

    if args.output:
        with open(args.output, "w", newline="", encoding="utf-8") as fh:
            write_csv(headers, rows, fh)
    else:
        write_csv(headers, rows, sys.stdout)

    if args.stats:
        print(json.dumps(stats.as_dict(), indent=2), file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
