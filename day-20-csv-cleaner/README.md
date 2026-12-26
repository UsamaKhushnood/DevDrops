# csv-cleaner

Day 20 of [DevDrops](../) — a zero-dependency Python CLI that tidies a
messy CSV export in one pass, and tells you exactly what it changed.

## What it does

- **Normalizes headers** to `snake_case` (`" First Name! "` → `first_name`),
  names blank headers by position (`column_3`), prefixes digit-leading
  names (`2026 Sales` → `col_2026_sales`), and suffixes collisions
  (`name`, `name_2`, `name_3`).
- **Trims whitespace** from every cell.
- **Drops fully empty rows** and **exact duplicate rows** (compared
  after trimming, order preserved).
- **Pads short rows / trims long rows** to the header width.
- Optionally **drops all-empty columns** and **sorts by a column**
  (numbers sort numerically and before text, blanks last).
- **Sniffs the delimiter** (comma, semicolon, tab, pipe) and handles
  quoted commas and UTF-8 BOMs correctly.
- `--stats` prints a JSON report: rows in/out, empties and duplicates
  dropped, columns dropped, headers renamed.

## Usage

```bash
# File to file, with a stats report on stderr
python3 csv_cleaner.py messy.csv -o clean.csv --stats

# Drop empty columns and sort
python3 csv_cleaner.py messy.csv --drop-empty-cols --sort-by qty -o clean.csv

# Keep duplicates
python3 csv_cleaner.py messy.csv --no-dedupe -o clean.csv

# Pipe through stdin/stdout
cat messy.csv | python3 csv_cleaner.py - > clean.csv

# Force a delimiter instead of sniffing
python3 csv_cleaner.py data.tsv --delimiter "$(printf '\t')" -o clean.csv
```

Exit codes: `0` success, `1` unreadable/empty input, `2` bad option
(e.g. `--sort-by` naming a column that doesn't exist after
normalization).

## Example

```bash
python3 example.py
```

```text
Cleaned CSV:
first_name,city,qty
Sara,Karachi,2
Bilal,Islamabad,7
Ali,Lahore,10

Stats:
{
  "rows_in": 5,
  "rows_out": 3,
  "empty_rows_dropped": 1,
  "duplicate_rows_dropped": 1,
  "empty_columns_dropped": [
    "notes"
  ],
  "headers_renamed": {
    "First Name": "first_name",
    " City ": "city",
    "Notes": "notes",
    "Qty": "qty"
  }
}
```

## Use it as a library

`clean()` is a pure function — parsed data in, cleaned data + stats out:

```python
from csv_cleaner import clean, read_csv

headers, rows = read_csv(open("messy.csv", encoding="utf-8-sig").read())
headers, rows, stats = clean(headers, rows, drop_empty_cols=True)
print(stats.rows_in, "->", stats.rows_out)
```

## Tests

```bash
python3 -m unittest test_csv_cleaner -v   # 15 tests
```

Python 3.10+, standard library only.
