# 📁 Folder Organizer

A tiny Python CLI that tidies any messy folder in seconds — no install, no dependencies, just Python 3.

## What it does

Sorts the files in a folder into subfolders by type:

| Folder | File types |
|---|---|
| Images | jpg, png, gif, webp, svg, ... |
| Documents | pdf, docx, txt, md, xlsx, pptx, csv, ... |
| Videos | mp4, mkv, mov, avi, webm, ... |
| Audio | mp3, wav, flac, ogg, ... |
| Archives | zip, rar, 7z, tar, gz |
| Code | py, js, ts, html, css, json, vue, php, ... |
| Others | everything else |

Only top-level files are moved. Files already inside a category folder are left alone, and files with the same name never overwrite each other (`report.pdf` becomes `report-1.pdf`).

## Usage

```bash
# Organize the current folder
python organize.py

# Organize a specific folder
python organize.py ~/Downloads

# Preview first — move nothing
python organize.py ~/Downloads --dry-run

# Undo the last run
python organize.py ~/Downloads --undo
```

Every run writes a `.organize-log.json` file in the folder, so `--undo` can put everything back exactly where it was.

## Requirements

- Python 3.6+ — that's it. No packages to install.

## License

MIT — use it however you like.
