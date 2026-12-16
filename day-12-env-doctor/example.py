"""Demo: lint a messy .env against its example. Run: python example.py"""
import tempfile
from pathlib import Path

import env_doctor

ENV = """\
APP_NAME=My Shop
APP_ENV=production
DB_PASSWORD=changeme
API_KEY=
API_KEY=real-key-set-twice
lowercase=true
UNDOCUMENTED=1
"""

EXAMPLE = """\
APP_NAME=
APP_ENV=
DB_PASSWORD=
API_KEY=
STRIPE_SECRET=
"""

with tempfile.TemporaryDirectory() as tmp:
    Path(tmp, ".env").write_text(ENV)
    Path(tmp, ".env.example").write_text(EXAMPLE)
    print("--- env-doctor .env --example .env.example ---")
    code = env_doctor.main([f"{tmp}/.env", "--example", f"{tmp}/.env.example"])
    print(f"exit code: {code}  (1 = errors found, as expected here)")
