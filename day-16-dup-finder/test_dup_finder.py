"""Tests for dup_finder.py — run: python -m unittest test_dup_finder -v"""

import json
import os
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
from pathlib import Path

import dup_finder as df


class DupFinderTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def write(self, rel, data, mtime=None):
        path = self.root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data if isinstance(data, bytes) else data.encode())
        if mtime is not None:
            os.utime(path, (mtime, mtime))
        return path

    # --- core detection -------------------------------------------------

    def test_identical_content_different_names_is_duplicate(self):
        a = self.write("a.txt", "same bytes")
        b = self.write("sub/b-copy.txt", "same bytes")
        self.write("c.txt", "different")
        result = df.find_duplicates([self.root])
        self.assertEqual(len(result.groups), 1)
        self.assertEqual(result.groups[0].paths, sorted([a, b]))
        self.assertEqual(result.duplicate_files, 1)
        self.assertEqual(result.wasted, len("same bytes"))

    def test_same_name_different_content_is_not_duplicate(self):
        self.write("x/report.txt", "version one!!")
        self.write("y/report.txt", "version two!!")  # same size, diff bytes
        result = df.find_duplicates([self.root])
        self.assertEqual(result.groups, [])

    def test_three_copies_one_group(self):
        for name in ("1.bin", "2.bin", "deep/3.bin"):
            self.write(name, b"\x00\x01\x02" * 100)
        result = df.find_duplicates([self.root])
        self.assertEqual(len(result.groups), 1)
        self.assertEqual(len(result.groups[0].paths), 3)
        self.assertEqual(result.wasted, 300 * 2)

    def test_empty_files_ignored_by_default(self):
        self.write("empty1", "")
        self.write("empty2", "")
        self.assertEqual(df.find_duplicates([self.root]).groups, [])
        # ...but found when min_size allows them
        result = df.find_duplicates([self.root], min_size=0)
        self.assertEqual(len(result.groups), 1)

    def test_min_size_filter(self):
        self.write("small1.txt", "tiny")
        self.write("small2.txt", "tiny")
        self.write("big1.bin", b"x" * 5000)
        self.write("big2.bin", b"x" * 5000)
        result = df.find_duplicates([self.root], min_size=df.parse_size("1KB"))
        self.assertEqual(len(result.groups), 1)
        self.assertEqual(result.groups[0].size, 5000)

    def test_multiple_roots_and_file_root(self):
        a = self.write("one/a.txt", "shared")
        b = self.write("two/b.txt", "shared")
        result = df.find_duplicates([a, self.root / "two"])
        self.assertEqual(len(result.groups), 1)
        self.assertEqual(result.groups[0].paths, sorted([a, b]))

    def test_overlapping_roots_count_file_once(self):
        self.write("a.txt", "dup")
        self.write("b.txt", "dup")
        result = df.find_duplicates([self.root, self.root])
        self.assertEqual(len(result.groups), 1)
        self.assertEqual(len(result.groups[0].paths), 2)

    def test_missing_root_is_error_not_crash(self):
        self.write("a.txt", "x")
        result = df.find_duplicates([self.root, self.root / "nope"])
        self.assertEqual(len(result.errors), 1)
        self.assertIn("not found", result.errors[0])

    def test_default_excludes_skip_node_modules(self):
        self.write("app.js", "code();")
        self.write("node_modules/pkg/app.js", "code();")
        self.assertEqual(df.find_duplicates([self.root]).groups, [])
        result = df.find_duplicates([self.root], use_default_excludes=False)
        self.assertEqual(len(result.groups), 1)

    def test_exclude_glob(self):
        self.write("keep.log", "log line")
        self.write("copy.log", "log line")
        result = df.find_duplicates([self.root], exclude_patterns=["*.log"])
        self.assertEqual(result.groups, [])

    def test_symlink_is_not_reported(self):
        target = self.write("real.txt", "content")
        try:
            (self.root / "link.txt").symlink_to(target)
        except OSError:
            self.skipTest("symlinks unavailable")
        self.assertEqual(df.find_duplicates([self.root]).groups, [])

    def test_groups_sorted_by_wasted_space(self):
        self.write("s1", b"a" * 10)
        self.write("s2", b"a" * 10)
        self.write("l1", b"b" * 999)
        self.write("l2", b"b" * 999)
        result = df.find_duplicates([self.root])
        self.assertEqual([g.size for g in result.groups], [999, 10])

    # --- keeper / deletion ----------------------------------------------

    def test_choose_keeper_strategies(self):
        old = self.write("a/old.txt", "data", mtime=1_000_000)
        new = self.write("very/long/path/new.txt", "data", mtime=2_000_000)
        paths = [old, new]
        self.assertEqual(df.choose_keeper(paths, "oldest"), old)
        self.assertEqual(df.choose_keeper(paths, "newest"), new)
        self.assertEqual(df.choose_keeper(paths, "shortest"), old)
        with self.assertRaises(ValueError):
            df.choose_keeper(paths, "random")

    def test_delete_keeps_oldest(self):
        keep = self.write("orig.txt", "payload", mtime=1_000_000)
        gone = self.write("copy.txt", "payload", mtime=2_000_000)
        result = df.find_duplicates([self.root])
        deleted, errors = df.delete_duplicates(result, keep="oldest")
        self.assertEqual(errors, [])
        self.assertEqual(deleted, [gone])
        self.assertTrue(keep.exists())
        self.assertFalse(gone.exists())

    # --- helpers ----------------------------------------------------------

    def test_parse_size(self):
        self.assertEqual(df.parse_size("512"), 512)
        self.assertEqual(df.parse_size("10KB"), 10 * 1024)
        self.assertEqual(df.parse_size("1.5MB"), int(1.5 * 1024 ** 2))
        self.assertEqual(df.parse_size("2 GiB"), 2 * 1024 ** 3)
        for bad in ("", "abc", "10XB", "-5KB"):
            with self.assertRaises(ValueError):
                df.parse_size(bad)

    def test_human_size(self):
        self.assertEqual(df.human_size(0), "0 B")
        self.assertEqual(df.human_size(512), "512 B")
        self.assertEqual(df.human_size(1536), "1.5 KiB")
        self.assertEqual(df.human_size(5 * 1024 ** 2), "5.0 MiB")

    # --- CLI --------------------------------------------------------------

    def run_cli(self, *args):
        out, err = StringIO(), StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            code = df.main([str(self.root), *args])
        return code, out.getvalue(), err.getvalue()

    def test_cli_report_exit_1_and_no_delete_without_yes(self):
        a = self.write("a.txt", "dup-data")
        b = self.write("b.txt", "dup-data")
        code, out, _ = self.run_cli("--delete")  # dry run: no --yes
        self.assertEqual(code, 1)
        self.assertIn("Dry run", out)
        self.assertTrue(a.exists() and b.exists())

    def test_cli_delete_with_yes(self):
        self.write("a.txt", "dup-data", mtime=1_000_000)
        self.write("b.txt", "dup-data", mtime=2_000_000)
        code, out, _ = self.run_cli("--delete", "--yes")
        self.assertEqual(code, 0)
        self.assertIn("Deleted 1 file(s)", out)
        self.assertEqual(len(list(self.root.iterdir())), 1)

    def test_cli_clean_folder_exit_0(self):
        self.write("only.txt", "unique")
        code, out, _ = self.run_cli()
        self.assertEqual(code, 0)
        self.assertIn("No duplicates", out)

    def test_cli_json(self):
        self.write("a.txt", "json-dup")
        self.write("b.txt", "json-dup")
        code, out, _ = self.run_cli("--json")
        self.assertEqual(code, 1)
        data = json.loads(out)
        self.assertEqual(data["duplicate_groups"], 1)
        self.assertEqual(data["extra_copies"], 1)
        self.assertEqual(data["reclaimable_bytes"], len("json-dup"))
        self.assertEqual(len(data["groups"][0]["paths"]), 2)
        self.assertEqual(data["deleted"], [])

    def test_cli_missing_path_exit_2(self):
        out, err = StringIO(), StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            code = df.main([str(self.root / "does-not-exist")])
        self.assertEqual(code, 2)


if __name__ == "__main__":
    unittest.main()
