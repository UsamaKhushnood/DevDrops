# md-toc

A tiny Python CLI that generates or updates a table of contents in any
Markdown file. No dependencies — just Python 3.

## What it does

- Collects headings (`#` to `######`) and renders a Markdown bullet list
  with GitHub-style anchors.
- Writes the TOC between `<!-- toc -->` and `<!-- /toc -->` markers. If a
  file has no markers yet, it inserts the block right after the first
  level-1 heading.
- Skips headings inside fenced code blocks.
- Duplicate headings get numbered anchors (`#setup`, `#setup-1`, ...),
  exactly like GitHub.
- `--check` mode exits non-zero when the TOC is stale — drop it in CI.

## Usage

```bash
python3 md_toc.py README.md            # insert/update the TOC in place
python3 md_toc.py README.md --stdout    # print the TOC instead
python3 md_toc.py README.md --check     # exit 1 if the TOC is out of date
python3 md_toc.py README.md --max-depth 2   # only H1 and H2
```

## Example

`example.md` before:

```markdown
# My Project

## Getting Started
## Usage
### Basic usage
```

After `python3 md_toc.py example.md`:

```markdown
# My Project

<!-- toc -->
- [My Project](#my-project)
  - [Getting Started](#getting-started)
  - [Usage](#usage)
    - [Basic usage](#basic-usage)
<!-- /toc -->
```

## Tests

```bash
python3 -m unittest test_md_toc -v
# 14 tests, all passing
```

## Files

| File | What it is |
|------|-----------|
| `md_toc.py` | The CLI (zero dependencies) |
| `test_md_toc.py` | Unit + CLI tests |
| `example.md` | Sample document to try it on |

Part of [DevDrops](https://github.com/UsamaKhushnood/DevDrops) — one small,
finished dev tool every day.
