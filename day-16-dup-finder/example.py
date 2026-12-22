"""Runnable demo: builds a messy folder in a temp dir and scans it.

    python example.py
"""

import tempfile
from pathlib import Path

import dup_finder as df


def main() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        (root / "photos").mkdir()
        (root / "backup").mkdir()
        # Same photo saved twice under different names:
        (root / "photos" / "sunset.jpg").write_bytes(b"fake-jpeg-bytes" * 500)
        (root / "backup" / "sunset-copy.jpg").write_bytes(b"fake-jpeg-bytes" * 500)
        # Same name, different content — NOT a duplicate:
        (root / "notes.txt").write_text("meeting notes v1")
        (root / "backup" / "notes.txt").write_text("meeting notes v2")
        # A unique file:
        (root / "readme.md").write_text("# hello")

        result = df.find_duplicates([root])
        for group in result.groups:
            print(f"Duplicate group ({df.human_size(group.size)} each, "
                  f"{df.human_size(group.wasted)} reclaimable):")
            for path in group.paths:
                print(f"  {path.relative_to(root)}")
        print(f"\n{result.files_scanned} files scanned, "
              f"{len(result.groups)} duplicate group(s), "
              f"{df.human_size(result.wasted)} reclaimable.")


if __name__ == "__main__":
    main()
