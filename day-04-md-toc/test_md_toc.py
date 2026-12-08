"""Tests for md_toc.py — run with: python3 -m unittest test_md_toc -v"""

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from md_toc import (
    build_toc,
    extract_headings,
    slugify,
    update_lines,
)


class TestSlugify(unittest.TestCase):
    def test_basic(self):
        self.assertEqual(slugify("Getting Started"), "getting-started")

    def test_drops_punctuation(self):
        self.assertEqual(slugify("Hello, World!"), "hello-world")

    def test_keeps_hyphens_and_digits(self):
        self.assertEqual(slugify("Version 2.0 Release"), "version-20-release")


class TestExtractHeadings(unittest.TestCase):
    def test_levels_and_anchors(self):
        lines = ["# Title\n", "## Usage\n", "### Options\n"]
        self.assertEqual(
            extract_headings(lines),
            [(1, "Title", "title"), (2, "Usage", "usage"), (3, "Options", "options")],
        )

    def test_duplicate_headings_get_numbered_anchors(self):
        lines = ["## Setup\n", "## Setup\n", "## Setup\n"]
        anchors = [h[2] for h in extract_headings(lines)]
        self.assertEqual(anchors, ["setup", "setup-1", "setup-2"])

    def test_max_depth(self):
        lines = ["# A\n", "## B\n", "### C\n", "#### D\n"]
        self.assertEqual(len(extract_headings(lines, max_depth=2)), 2)

    def test_headings_in_code_fences_are_ignored(self):
        lines = [
            "## Real\n",
            "```\n",
            "## Not a heading\n",
            "```\n",
            "~~~\n",
            "## Also not one\n",
            "~~~\n",
            "## Also real\n",
        ]
        titles = [h[1] for h in extract_headings(lines)]
        self.assertEqual(titles, ["Real", "Also real"])

    def test_inline_markdown_is_stripped(self):
        lines = ["## Using [links](https://example.com) and `code`\n"]
        self.assertEqual(
            extract_headings(lines),
            [(2, "Using links and code", "using-links-and-code")],
        )


class TestBuildToc(unittest.TestCase):
    def test_indentation_by_level(self):
        headings = [(1, "Title", "title"), (2, "Usage", "usage"), (3, "X", "x")]
        self.assertEqual(
            build_toc(headings),
            ["- [Title](#title)", "  - [Usage](#usage)", "    - [X](#x)"],
        )


class TestUpdateLines(unittest.TestCase):
    def test_replaces_existing_toc_block(self):
        lines = [
            "# Doc\n",
            "<!-- toc -->\n",
            "- [Old](#old)\n",
            "<!-- /toc -->\n",
            "## New Section\n",
        ]
        updated = update_lines(lines)
        self.assertIn("  - [New Section](#new-section)\n", updated)
        self.assertNotIn("- [Old](#old)\n", updated)

    def test_inserts_after_first_h1_when_no_markers(self):
        lines = ["# Doc\n", "\n", "Some text.\n", "## Section\n"]
        updated = update_lines(lines)
        toc_index = updated.index("<!-- toc -->\n")
        self.assertEqual(updated[0], "# Doc\n")
        self.assertEqual(toc_index, 2)
        self.assertIn("  - [Section](#section)\n", updated)


class TestCli(unittest.TestCase):
    def run_cli(self, *args):
        return subprocess.run(
            [sys.executable, str(Path(__file__).parent / "md_toc.py"), *args],
            capture_output=True,
            text=True,
        )

    def test_stdout_mode(self):
        with tempfile.TemporaryDirectory() as tmp:
            md = Path(tmp) / "doc.md"
            md.write_text("# Doc\n\n## Alpha\n\n## Beta\n")
            result = self.run_cli(str(md), "--stdout")
            self.assertEqual(result.returncode, 0)
            self.assertIn("- [Doc](#doc)", result.stdout)
            self.assertIn("  - [Alpha](#alpha)", result.stdout)

    def test_in_place_update_and_check(self):
        with tempfile.TemporaryDirectory() as tmp:
            md = Path(tmp) / "doc.md"
            md.write_text("# Doc\n\n## Alpha\n")
            result = self.run_cli(str(md))
            self.assertEqual(result.returncode, 0)
            self.assertIn("<!-- toc -->", md.read_text())
            # --check passes now that the TOC is fresh
            self.assertEqual(self.run_cli(str(md), "--check").returncode, 0)
            # Editing the file makes the TOC stale again
            md.write_text(md.read_text() + "\n## Beta\n")
            self.assertEqual(self.run_cli(str(md), "--check").returncode, 1)

    def test_missing_file_exits_2(self):
        result = self.run_cli("does-not-exist.md")
        self.assertEqual(result.returncode, 2)


if __name__ == "__main__":
    unittest.main()
