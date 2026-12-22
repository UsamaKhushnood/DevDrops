#!/usr/bin/env python3
"""dup-finder — find duplicate files by content, not by name.

Scans one or more folders recursively, groups files by size first
(so unique-sized files are never read), then SHA-256 hashes only the
same-size candidates. Two files are duplicates only when their bytes
are identical — same name with different content is not a duplicate,
and different names with identical content are.

Safety first: the default mode only reports. Deleting requires both
--delete and --yes, and one copy (the "keeper") is always kept.

Stdlib only. Python 3.9+.

Usage:
    python dup_finder.py ~/Downloads
    python dup_finder.py . ~/Pictures --min-size 1MB
    python dup_finder.py . --json
    python dup_finder.py . --keep newest --delete        # dry-run plan
    python dup_finder.py . --keep newest --delete --yes  # actually delete

Exit codes: 0 = no duplicates (or duplicates deleted),
            1 = duplicates found in report mode,
            2 = bad input / nothing scanned.
"""

from __future__ import annotations

import argparse
import fnmatch
import hashlib
import json
import os
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path

DEFAULT_EXCLUDE_DIRS = {".git", "__pycache__", "node_modules", ".venv"}
CHUNK = 1024 * 1024  # 1 MiB hashing chunks

_SIZE_UNITS = {
    "": 1, "b": 1,
    "k": 1024, "kb": 1024, "kib": 1024,
    "m": 1024 ** 2, "mb": 1024 ** 2, "mib": 1024 ** 2,
    "g": 1024 ** 3, "gb": 1024 ** 3, "gib": 1024 ** 3,
    "t": 1024 ** 4, "tb": 1024 ** 4, "tib": 1024 ** 4,
}


def parse_size(text: str) -> int:
    """Parse '512', '10KB', '1.5MB', '2 GiB' into a byte count."""
    m = re.fullmatch(r"\s*(\d+(?:\.\d+)?)\s*([a-zA-Z]{0,3})\s*", text or "")
    if not m or m.group(2).lower() not in _SIZE_UNITS:
        raise ValueError(f"invalid size: {text!r} (try 512, 10KB, 1.5MB)")
    return int(float(m.group(1)) * _SIZE_UNITS[m.group(2).lower()])


def human_size(num_bytes: int) -> str:
    """Format bytes as e.g. '512 B', '1.5 KiB', '23.4 MiB'."""
    size = float(num_bytes)
    for unit in ("B", "KiB", "MiB", "GiB", "TiB"):
        if size < 1024 or unit == "TiB":
            return f"{size:.0f} {unit}" if unit == "B" else f"{size:.1f} {unit}"
        size /= 1024
    return f"{size:.1f} TiB"  # pragma: no cover


@dataclass
class DuplicateGroup:
    size: int                 # bytes per file
    sha256: str
    paths: list[Path]         # sorted, 2+ entries

    @property
    def wasted(self) -> int:
        """Bytes reclaimable by keeping one copy and deleting the rest."""
        return self.size * (len(self.paths) - 1)


@dataclass
class ScanResult:
    groups: list[DuplicateGroup] = field(default_factory=list)
    files_scanned: int = 0
    errors: list[str] = field(default_factory=list)

    @property
    def wasted(self) -> int:
        return sum(g.wasted for g in self.groups)

    @property
    def duplicate_files(self) -> int:
        return sum(len(g.paths) - 1 for g in self.groups)


def _hash_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(CHUNK), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _iter_files(roots, exclude_patterns, use_default_excludes, errors):
    """Yield candidate file Paths under roots, collecting problems."""
    seen_inodes: set[tuple[int, int]] = set()
    for root in roots:
        root = Path(root)
        if root.is_file():
            candidates = [root]
        elif root.is_dir():
            candidates = []
            for dirpath, dirnames, filenames in os.walk(root):
                if use_default_excludes:
                    dirnames[:] = [d for d in dirnames
                                   if d not in DEFAULT_EXCLUDE_DIRS]
                dirnames[:] = [d for d in dirnames
                               if not _excluded(Path(dirpath) / d,
                                                exclude_patterns)]
                candidates.extend(Path(dirpath) / name for name in filenames)
        else:
            errors.append(f"{root}: not found")
            continue
        for path in candidates:
            if _excluded(path, exclude_patterns):
                continue
            if path.is_symlink():
                continue  # never follow/report symlinks: target may be a dup
            try:
                st = path.stat()
            except OSError as exc:
                errors.append(f"{path}: {exc.strerror or exc}")
                continue
            inode = (st.st_dev, st.st_ino)
            if inode in seen_inodes:
                continue  # same file reached twice (hardlink / overlapping roots)
            seen_inodes.add(inode)
            yield path, st.st_size


def _excluded(path: Path, patterns) -> bool:
    text = str(path)
    return any(fnmatch.fnmatch(text, p) or fnmatch.fnmatch(path.name, p)
               for p in patterns)


def find_duplicates(roots, min_size: int = 1, exclude_patterns=(),
                    use_default_excludes: bool = True) -> ScanResult:
    """Scan roots and return duplicate groups, largest waste first."""
    result = ScanResult()
    by_size: dict[int, list[Path]] = {}
    for path, size in _iter_files(roots, exclude_patterns,
                                  use_default_excludes, result.errors):
        result.files_scanned += 1
        if size >= min_size:
            by_size.setdefault(size, []).append(path)

    for size, paths in by_size.items():
        if len(paths) < 2:
            continue  # unique size: cannot have a duplicate, never hashed
        by_hash: dict[str, list[Path]] = {}
        for path in paths:
            try:
                by_hash.setdefault(_hash_file(path), []).append(path)
            except OSError as exc:
                result.errors.append(f"{path}: {exc.strerror or exc}")
        for sha256, dup_paths in by_hash.items():
            if len(dup_paths) > 1:
                result.groups.append(DuplicateGroup(
                    size=size, sha256=sha256, paths=sorted(dup_paths)))

    result.groups.sort(key=lambda g: (-g.wasted, str(g.paths[0])))
    return result


def choose_keeper(paths, keep: str = "oldest") -> Path:
    """Pick which copy survives a --delete run."""
    if keep == "oldest":
        return min(paths, key=lambda p: (p.stat().st_mtime, str(p)))
    if keep == "newest":
        return max(paths, key=lambda p: (p.stat().st_mtime, str(p)))
    if keep == "shortest":
        return min(paths, key=lambda p: (len(str(p)), str(p)))
    raise ValueError(f"unknown keep strategy: {keep!r}")


def delete_duplicates(result: ScanResult, keep: str = "oldest"):
    """Delete every copy except each group's keeper.

    Returns (deleted_paths, errors). The keeper is re-checked right
    before each deletion: if it vanished, the whole group is skipped
    rather than risk deleting the last copy.
    """
    deleted, errors = [], []
    for group in result.groups:
        keeper = choose_keeper(group.paths, keep)
        for path in group.paths:
            if path == keeper:
                continue
            if not keeper.exists():
                errors.append(f"{path}: skipped, keeper {keeper} is gone")
                continue
            try:
                path.unlink()
                deleted.append(path)
            except OSError as exc:
                errors.append(f"{path}: {exc.strerror or exc}")
    return deleted, errors


def _report_text(result: ScanResult, keep: str, delete: bool) -> str:
    lines = []
    for group in result.groups:
        keeper = choose_keeper(group.paths, keep) if delete else None
        lines.append(f"{human_size(group.size)} x{len(group.paths)} "
                     f"(wasted {human_size(group.wasted)})  "
                     f"sha256:{group.sha256[:12]}…")
        for path in group.paths:
            mark = "  [keep]  " if path == keeper else "          "
            lines.append(f"{mark}{path}")
    if result.groups:
        lines.append(
            f"\n{len(result.groups)} duplicate group(s), "
            f"{result.duplicate_files} extra cop"
            f"{'y' if result.duplicate_files == 1 else 'ies'}, "
            f"{human_size(result.wasted)} reclaimable "
            f"({result.files_scanned} files scanned)")
    else:
        lines.append(f"No duplicates found ({result.files_scanned} files scanned).")
    return "\n".join(lines)


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(
        prog="dup_finder.py",
        description="Find duplicate files by content (SHA-256). "
                    "Report-only unless --delete --yes is given.")
    parser.add_argument("paths", nargs="*", default=["."],
                        help="folders/files to scan (default: current folder)")
    parser.add_argument("--min-size", default="1",
                        help="ignore files smaller than this, e.g. 10KB, 1MB "
                             "(default: 1 byte, so empty files are ignored)")
    parser.add_argument("--exclude", action="append", default=[],
                        metavar="GLOB",
                        help="skip paths matching GLOB (repeatable)")
    parser.add_argument("--no-default-excludes", action="store_true",
                        help="also scan .git, __pycache__, node_modules, .venv")
    parser.add_argument("--keep", choices=("oldest", "newest", "shortest"),
                        default="oldest",
                        help="which copy survives --delete (default: oldest)")
    parser.add_argument("--delete", action="store_true",
                        help="plan deletion of extra copies (needs --yes to run)")
    parser.add_argument("--yes", action="store_true",
                        help="confirm --delete; without it, --delete is a dry run")
    parser.add_argument("--json", action="store_true",
                        help="machine-readable report")
    args = parser.parse_args(argv)

    try:
        min_size = parse_size(args.min_size)
    except ValueError as exc:
        parser.error(str(exc))

    result = find_duplicates(
        args.paths, min_size=min_size, exclude_patterns=args.exclude,
        use_default_excludes=not args.no_default_excludes)

    for error in result.errors:
        print(f"warning: {error}", file=sys.stderr)
    if result.files_scanned == 0:
        print("error: nothing scanned (check the paths)", file=sys.stderr)
        return 2

    # Build the report before deleting: keeper choice stats the files,
    # and deleted copies can no longer be stat'ed.
    report = _report_text(result, keep=args.keep, delete=args.delete)
    json_groups = [{
        "size": g.size, "sha256": g.sha256,
        "paths": [str(p) for p in g.paths],
        "keeper": str(choose_keeper(g.paths, args.keep)),
    } for g in result.groups]

    deleted = []
    if args.delete and args.yes and result.groups:
        deleted, del_errors = delete_duplicates(result, keep=args.keep)
        for error in del_errors:
            print(f"warning: {error}", file=sys.stderr)

    if args.json:
        print(json.dumps({
            "files_scanned": result.files_scanned,
            "duplicate_groups": len(result.groups),
            "extra_copies": result.duplicate_files,
            "reclaimable_bytes": result.wasted,
            "groups": json_groups,
            "deleted": [str(p) for p in deleted],
            "errors": result.errors,
        }, indent=2))
    else:
        print(report)
        if args.delete and not args.yes and result.groups:
            print("Dry run — nothing deleted. Re-run with --delete --yes "
                  "to delete the copies not marked [keep].")
        if deleted:
            print(f"Deleted {len(deleted)} file(s), "
                  f"reclaimed {human_size(result.wasted)}.")

    if deleted or not result.groups:
        return 0
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
