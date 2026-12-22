# Day 16 — dup-finder 🔍

A stdlib-only Python CLI that finds **duplicate files by content, not by
name** — and never deletes anything unless you explicitly tell it to,
twice.

Two files are duplicates only when their bytes are identical (SHA-256).
Same name with different content is *not* flagged; different names with
identical content *are*. Files are grouped by size first, so a file whose
size is unique is never even read — hashing only happens for same-size
candidates, which keeps scans of big folders fast.

## Usage

```bash
python dup_finder.py ~/Downloads                  # report only (default)
python dup_finder.py . ~/Pictures --min-size 1MB  # several folders, skip small files
python dup_finder.py . --exclude "*.log"          # skip glob matches (repeatable)
python dup_finder.py . --json                     # machine-readable report
python dup_finder.py . --keep newest --delete     # dry-run deletion plan
python dup_finder.py . --keep newest --delete --yes   # actually delete
```

Example output:

```
7.3 KiB x2 (wasted 7.3 KiB)  sha256:da50ddf567a2…
  [keep]  /home/you/photos/sunset.jpg
          /home/you/backup/sunset-copy.jpg

1 duplicate group(s), 1 extra copy, 7.3 KiB reclaimable (5 files scanned)
Dry run — nothing deleted. Re-run with --delete --yes to delete the copies not marked [keep].
```

## Safety rules

- **Report-only by default.** `--delete` alone is a dry run that shows the
  plan; deletion happens only with `--delete --yes` together.
- **One copy always survives** — the keeper, chosen with
  `--keep oldest` (default), `newest`, or `shortest` (shortest path).
  The keeper is re-checked before every deletion; if it has vanished,
  that group is skipped instead of deleting the last copy.
- **Symlinks are never reported or followed**, hardlinks and overlapping
  scan roots count a file once, and `.git`, `__pycache__`,
  `node_modules`, `.venv` are skipped unless `--no-default-excludes`.
- Empty files are ignored by default (`--min-size 1`); pass
  `--min-size 0` to include them.

Exit codes: `0` no duplicates (or duplicates deleted), `1` duplicates
found in report mode, `2` bad input / nothing scanned — so it can gate a
cleanup script or CI artifact check.

## Use it as a library

```python
import dup_finder as df

result = df.find_duplicates(["~/Downloads"], min_size=df.parse_size("1MB"))
for group in result.groups:
    print(df.human_size(group.wasted), "reclaimable:", group.paths)
print("total reclaimable:", df.human_size(result.wasted))
```

## Files

- `dup_finder.py` — the tool (also importable: `find_duplicates()`,
  `choose_keeper()`, `delete_duplicates()`, `parse_size()`, `human_size()`)
- `test_dup_finder.py` — 21 unittest cases (detection, keeper strategies,
  dry-run vs `--yes` deletion, JSON, exit codes)
- `example.py` — runnable demo on a temp folder

## Run the tests

```bash
python -m unittest test_dup_finder -v
python example.py
```

Requires Python 3.9+. No dependencies.
