#!/usr/bin/env python3
"""
organize.py — tidy up any messy folder in seconds.

Sorts the files in a folder into subfolders by type:

    Images, Documents, Videos, Audio, Archives, Code, Others

Usage:
    python organize.py [folder] [--dry-run] [--undo]

    folder      Folder to organize (default: current folder)
    --dry-run   Show what would move, move nothing
    --undo      Undo the last organize run (uses .organize-log.json)

Only files in the top level of the folder are moved. Files already
inside a category folder are left alone. A log file is written so
every run can be undone.
"""

import argparse
import json
import os
import shutil
import sys
from datetime import datetime

CATEGORIES = {
    "Images": {".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".svg", ".ico", ".heic"},
    "Documents": {".pdf", ".doc", ".docx", ".txt", ".md", ".xls", ".xlsx", ".ppt", ".pptx", ".csv", ".rtf"},
    "Videos": {".mp4", ".mkv", ".mov", ".avi", ".webm", ".flv", ".wmv"},
    "Audio": {".mp3", ".wav", ".flac", ".ogg", ".m4a", ".aac"},
    "Archives": {".zip", ".rar", ".7z", ".tar", ".gz"},
    "Code": {".py", ".js", ".ts", ".html", ".css", ".json", ".vue", ".php", ".java", ".c", ".cpp"},
}

LOG_NAME = ".organize-log.json"
SELF = os.path.basename(__file__)


def category_for(filename):
    ext = os.path.splitext(filename)[1].lower()
    for name, exts in CATEGORIES.items():
        if ext in exts:
            return name
    return "Others"


def unique_path(folder, filename):
    """Avoid overwriting: report-1.pdf, report-2.pdf, ..."""
    base, ext = os.path.splitext(filename)
    candidate = os.path.join(folder, filename)
    n = 1
    while os.path.exists(candidate):
        candidate = os.path.join(folder, f"{base}-{n}{ext}")
        n += 1
    return candidate


def organize(folder, dry_run=False):
    folder = os.path.abspath(folder)
    if not os.path.isdir(folder):
        print(f"Error: '{folder}' is not a folder.")
        return 0

    moves = []
    for entry in sorted(os.listdir(folder)):
        src = os.path.join(folder, entry)
        if not os.path.isfile(src):
            continue
        if entry in (SELF, LOG_NAME):
            continue
        dest_dir = os.path.join(folder, category_for(entry))
        dest = unique_path(dest_dir, entry)
        moves.append((src, dest))

    if not moves:
        print("Nothing to organize — folder is already tidy.")
        return 0

    for src, dest in moves:
        print(f"{os.path.basename(src):40s} -> {os.path.relpath(dest, folder)}")
        if not dry_run:
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            shutil.move(src, dest)

    if dry_run:
        print(f"\nDry run: {len(moves)} file(s) would move. Nothing was changed.")
    else:
        log_path = os.path.join(folder, LOG_NAME)
        with open(log_path, "w", encoding="utf-8") as f:
            json.dump(
                {"when": datetime.now().isoformat(), "moves": moves},
                f, indent=2,
            )
        print(f"\nDone: {len(moves)} file(s) organized. Log saved to {LOG_NAME} (run --undo to reverse).")
    return len(moves)


def undo(folder):
    folder = os.path.abspath(folder)
    log_path = os.path.join(folder, LOG_NAME)
    if not os.path.exists(log_path):
        print("Nothing to undo — no organize log found in this folder.")
        return 0
    with open(log_path, encoding="utf-8") as f:
        log = json.load(f)
    moved_back = 0
    for src, dest in log["moves"]:
        if os.path.exists(dest):
            target = unique_path(folder, os.path.basename(src))
            shutil.move(dest, target)
            moved_back += 1
    # Remove empty category folders left behind.
    for name in list(CATEGORIES) + ["Others"]:
        path = os.path.join(folder, name)
        if os.path.isdir(path) and not os.listdir(path):
            os.rmdir(path)
    os.remove(log_path)
    print(f"Undone: {moved_back} file(s) moved back.")
    return moved_back


def main():
    parser = argparse.ArgumentParser(description="Organize a folder's files by type.")
    parser.add_argument("folder", nargs="?", default=".", help="Folder to organize (default: current folder)")
    parser.add_argument("--dry-run", action="store_true", help="Preview only, move nothing")
    parser.add_argument("--undo", action="store_true", help="Undo the last organize run")
    args = parser.parse_args()

    if args.undo:
        sys.exit(0 if undo(args.folder) >= 0 else 1)
    organize(args.folder, dry_run=args.dry_run)


if __name__ == "__main__":
    main()
