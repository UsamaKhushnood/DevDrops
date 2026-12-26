"""Tests for csv_cleaner. Run: python3 -m unittest test_csv_cleaner -v"""

import io
import unittest

from csv_cleaner import clean, normalize_header, normalize_headers, read_csv, write_csv


class TestHeaders(unittest.TestCase):
    def test_snake_case(self):
        self.assertEqual(normalize_header(" First Name! ", 0), "first_name")

    def test_empty_header_gets_position_name(self):
        self.assertEqual(normalize_header("", 2), "column_3")
        self.assertEqual(normalize_header("  ", 0), "column_1")

    def test_leading_digit_prefixed(self):
        self.assertEqual(normalize_header("2026 Sales", 0), "col_2026_sales")

    def test_collisions_suffixed(self):
        self.assertEqual(
            normalize_headers(["Name", "name", "NAME "]),
            ["name", "name_2", "name_3"],
        )


class TestClean(unittest.TestCase):
    def test_trims_cells_and_drops_empty_rows(self):
        headers, rows, stats = clean(
            ["Name", "City"],
            [["  Ali ", " Lahore "], ["", ""], ["Sara", "Karachi"]],
        )
        self.assertEqual(headers, ["name", "city"])
        self.assertEqual(rows, [["Ali", "Lahore"], ["Sara", "Karachi"]])
        self.assertEqual(stats.empty_rows_dropped, 1)
        self.assertEqual(stats.rows_in, 3)
        self.assertEqual(stats.rows_out, 2)

    def test_dedupes_exact_rows_after_trimming(self):
        _, rows, stats = clean(
            ["a", "b"], [["1", "2"], [" 1", "2 "], ["3", "4"]]
        )
        self.assertEqual(rows, [["1", "2"], ["3", "4"]])
        self.assertEqual(stats.duplicate_rows_dropped, 1)

    def test_no_dedupe_keeps_duplicates(self):
        _, rows, _ = clean(["a"], [["1"], ["1"]], dedupe=False)
        self.assertEqual(rows, [["1"], ["1"]])

    def test_short_rows_padded_long_rows_trimmed(self):
        _, rows, _ = clean(["a", "b", "c"], [["1"], ["1", "2", "3", "4"]])
        self.assertEqual(rows, [["1", "", ""], ["1", "2", "3"]])

    def test_drop_empty_columns(self):
        headers, rows, stats = clean(
            ["Name", "Notes", "City"],
            [["Ali", "", "Lahore"], ["Sara", " ", "Karachi"]],
            drop_empty_cols=True,
        )
        self.assertEqual(headers, ["name", "city"])
        self.assertEqual(rows, [["Ali", "Lahore"], ["Sara", "Karachi"]])
        self.assertEqual(stats.empty_columns_dropped, ["notes"])

    def test_sort_numeric_before_text_blanks_last(self):
        _, rows, _ = clean(
            ["item", "qty"],
            [["a", "10"], ["b", "2"], ["c", ""], ["d", "many"]],
            sort_by="qty",
        )
        self.assertEqual([r[0] for r in rows], ["b", "a", "d", "c"])

    def test_sort_unknown_column_raises(self):
        with self.assertRaises(ValueError):
            clean(["a"], [["1"]], sort_by="nope")

    def test_headers_renamed_reported(self):
        _, _, stats = clean(["First Name", "city"], [["Ali", "Lahore"]])
        self.assertEqual(stats.headers_renamed, {"First Name": "first_name"})


class TestIo(unittest.TestCase):
    def test_semicolon_delimiter_sniffed(self):
        headers, rows = read_csv("name;city\nAli;Lahore\n")
        self.assertEqual(headers, ["name", "city"])
        self.assertEqual(rows, [["Ali", "Lahore"]])

    def test_quoted_commas_survive_round_trip(self):
        headers, rows = read_csv('name,note\nAli,"hi, there"\n')
        out = io.StringIO()
        write_csv(headers, rows, out)
        self.assertEqual(out.getvalue(), 'name,note\nAli,"hi, there"\n')

    def test_empty_input(self):
        self.assertEqual(read_csv(""), ([], []))


if __name__ == "__main__":
    unittest.main()
