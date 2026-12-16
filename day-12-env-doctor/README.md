# Day 12 — env-doctor 🩺

A stdlib-only Python CLI that lints a `.env` file — and **never prints its
values**, only key names and line numbers, so the output is safe for CI logs
and issue reports.

## What it catches

| Check | Level |
|---|---|
| Key in `.env.example` but missing in `.env` | error |
| Duplicate key (most parsers silently keep only the last value) | error |
| Line that isn't `KEY=value`, invalid key name, unterminated quote | error |
| Empty value, or empty where the example sets a value | warning / error |
| Placeholder left in place (`changeme`, `your-api-key`, `xxx`, …) | warning |
| Unquoted value with spaces or `#` (often truncated by parsers) | warning |
| Key not documented in the example, non-`UPPER_SNAKE_CASE` key | info |

## Usage

```bash
python env_doctor.py                     # lints ./.env
python env_doctor.py .env.production --example .env.example
python env_doctor.py --strict            # warnings fail too (CI gate)
python env_doctor.py --json              # machine-readable report
```

Example output:

```
.env: error: STRIPE_SECRET: in example file but missing here
.env:5: error: API_KEY: duplicate key (first set on line 4; most parsers keep only the last value)
.env:1: warning: APP_NAME: unquoted value contains spaces — wrap it in quotes
.env:3: warning: DB_PASSWORD: value looks like an unreplaced placeholder
.env: 6 keys, 2 error(s), 2 warning(s)
```

Exit codes: `0` clean (warnings allowed), `1` errors found (or warnings with
`--strict`), `2` file problem — so it drops straight into a CI step or a
pre-deploy hook:

```yaml
- run: python env_doctor.py .env --example .env.example --strict
```

Handles `export KEY=value`, single/double-quoted values, inline comments
(`PORT=8000 # dev`), and values containing `=` (tokens, connection strings).

## Files

- `env_doctor.py` — the tool (also importable: `parse()` / `check()`)
- `test_env_doctor.py` — 16 unittest cases, including a "secrets never print" test
- `example.py` — runnable demo against a deliberately messy `.env`

## Run the tests

```bash
python -m unittest test_env_doctor -v
python example.py
```

Requires Python 3.9+. No dependencies.
