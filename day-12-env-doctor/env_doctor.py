#!/usr/bin/env python3
"""env-doctor — lint a .env file without ever printing its values.

Checks for the mistakes that break deploys at 2am:
  * keys present in .env.example but missing (or empty) in .env
  * duplicate keys (the last one silently wins in most parsers)
  * lines that are not KEY=value, invalid key names, unterminated quotes
  * placeholder values left in place (changeme, your-key-here, xxx, ...)
  * unquoted values containing spaces or a # (often truncated by parsers)
  * keys in .env that .env.example does not document (info only)

Values are never echoed back — only key names and line numbers — so the
output is safe to paste into CI logs and issue reports.

Usage:
    python env_doctor.py [.env] [--example .env.example] [--strict] [--json]

Exit code: 0 = clean (warnings allowed), 1 = errors found (or warnings
with --strict), 2 = file problem. Stdlib only, Python 3.9+.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path

KEY_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
PLACEHOLDERS = {
    "changeme", "change-me", "change_me", "your-key-here", "your_key_here",
    "your-secret-here", "xxx", "xxxx", "todo", "replace-me", "replace_me",
    "placeholder", "example", "test", "secret", "password", "123456",
}


@dataclass
class Issue:
    level: str          # "error" | "warning" | "info"
    line: int | None    # 1-based, None for whole-file issues
    key: str | None
    message: str

    def to_dict(self) -> dict:
        return {"level": self.level, "line": self.line,
                "key": self.key, "message": self.message}


@dataclass
class Parsed:
    values: dict[str, str] = field(default_factory=dict)
    lines: dict[str, int] = field(default_factory=dict)
    issues: list[Issue] = field(default_factory=list)


def parse(text: str) -> Parsed:
    """Parse .env text, collecting issues instead of raising."""
    out = Parsed()
    for lineno, raw in enumerate(text.splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("export "):
            line = line[len("export "):].lstrip()
        if "=" not in line:
            out.issues.append(Issue("error", lineno, None,
                                    "not a KEY=value line"))
            continue
        key, _, value = line.partition("=")
        key, value = key.strip(), value.strip()
        if not KEY_RE.match(key):
            out.issues.append(Issue("error", lineno, key or None,
                                    f"invalid key name {key!r}"))
            continue
        if key in out.values:
            out.issues.append(Issue(
                "error", lineno, key,
                f"duplicate key (first set on line {out.lines[key]}; "
                "most parsers keep only the last value)"))
        quoted = len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'"
        if value[:1] and value[0] in "\"'" and not quoted:
            out.issues.append(Issue("error", lineno, key,
                                    "unterminated quoted value"))
        inner = value[1:-1] if quoted else value
        if not quoted:
            # An inline comment after whitespace ends the value in many parsers.
            inner = re.split(r"\s+#", inner, maxsplit=1)[0].strip()
            if " " in inner or "\t" in inner:
                out.issues.append(Issue(
                    "warning", lineno, key,
                    "unquoted value contains spaces — wrap it in quotes"))
            if "#" in inner:
                out.issues.append(Issue(
                    "warning", lineno, key,
                    "unquoted value contains # — many parsers treat it "
                    "as a comment; wrap it in quotes"))
        out.values[key] = inner
        out.lines[key] = lineno
    return out


def check(env: Parsed, example: Parsed | None = None) -> list[Issue]:
    """Value-level and cross-file checks on top of parse issues."""
    issues = list(env.issues)
    for key, value in env.values.items():
        line = env.lines[key]
        if value == "":
            issues.append(Issue("warning", line, key, "empty value"))
        elif value.lower() in PLACEHOLDERS or value.lower().startswith("your-"):
            issues.append(Issue("warning", line, key,
                                "value looks like an unreplaced placeholder"))
        if key != key.upper():
            issues.append(Issue("info", line, key,
                                "key is not UPPER_SNAKE_CASE (convention)"))
    if example is not None:
        for key in example.values:
            if key not in env.values:
                issues.append(Issue("error", None, key,
                                    "in example file but missing here"))
            elif env.values[key] == "" and example.values[key] != "":
                issues.append(Issue("error", env.lines[key], key,
                                    "empty here but the example sets a value"))
        for key in env.values:
            if key not in example.values:
                issues.append(Issue("info", env.lines[key], key,
                                    "not documented in the example file"))
    order = {"error": 0, "warning": 1, "info": 2}
    return sorted(issues, key=lambda i: (order[i.level], i.line or 0, i.key or ""))


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("env", nargs="?", default=".env", help="file to lint (default .env)")
    ap.add_argument("--example", help="template file to compare against, e.g. .env.example")
    ap.add_argument("--strict", action="store_true", help="warnings also fail (exit 1)")
    ap.add_argument("--json", action="store_true", help="machine-readable output")
    args = ap.parse_args(argv)

    try:
        env = parse(Path(args.env).read_text(encoding="utf-8"))
        example = (parse(Path(args.example).read_text(encoding="utf-8"))
                   if args.example else None)
    except OSError as exc:
        print(f"env-doctor: {exc}", file=sys.stderr)
        return 2

    issues = check(env, example)
    errors = sum(i.level == "error" for i in issues)
    warnings = sum(i.level == "warning" for i in issues)

    if args.json:
        print(json.dumps({"file": args.env, "keys": len(env.values),
                          "errors": errors, "warnings": warnings,
                          "issues": [i.to_dict() for i in issues]}, indent=2))
    else:
        for i in issues:
            where = f"{args.env}:{i.line}" if i.line else args.env
            print(f"{where}: {i.level}: {i.key + ': ' if i.key else ''}{i.message}")
        print(f"{args.env}: {len(env.values)} keys, "
              f"{errors} error(s), {warnings} warning(s)"
              + (" — clean" if not issues else ""))
    return 1 if errors or (args.strict and warnings) else 0


if __name__ == "__main__":
    sys.exit(main())
