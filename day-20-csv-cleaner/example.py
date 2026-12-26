"""Demo: clean a small messy export and print before/after + stats."""

import json

from csv_cleaner import clean, read_csv

MESSY = """\
First Name, City ,Notes,Qty
  Ali , Lahore ,,10
Sara,Karachi,,2
Ali,Lahore,,10
,,,
Bilal,Islamabad,,7
"""


def main() -> None:
    headers, rows = read_csv(MESSY)
    headers, rows, stats = clean(
        headers, rows, drop_empty_cols=True, sort_by="qty"
    )
    print("Cleaned CSV:")
    print(",".join(headers))
    for row in rows:
        print(",".join(row))
    print("\nStats:")
    print(json.dumps(stats.as_dict(), indent=2))


if __name__ == "__main__":
    main()
