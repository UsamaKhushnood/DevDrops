"""Tests for env_doctor. Run: python -m unittest test_env_doctor -v"""
import io
import json
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

import env_doctor
from env_doctor import check, parse


def levels(issues):
    return [(i.level, i.key) for i in issues]


class ParseTests(unittest.TestCase):
    def test_basic_and_export_and_comments(self):
        p = parse("# hi\nAPP_NAME=Shop\nexport DEBUG=true\n\nPORT=8000\n")
        self.assertEqual(p.values, {"APP_NAME": "Shop", "DEBUG": "true", "PORT": "8000"})
        self.assertEqual(p.issues, [])

    def test_quoted_values_keep_spaces_and_hash(self):
        p = parse('GREETING="hello # world"\nSINGLE=\'a b\'\n')
        self.assertEqual(p.values["GREETING"], "hello # world")
        self.assertEqual(p.values["SINGLE"], "a b")
        self.assertEqual(check(p), [])

    def test_inline_comment_stripped_from_unquoted(self):
        p = parse("PORT=8000 # dev only\n")
        self.assertEqual(p.values["PORT"], "8000")

    def test_value_may_contain_equals(self):
        p = parse("TOKEN=abc=def==\n")
        self.assertEqual(p.values["TOKEN"], "abc=def==")


class CheckTests(unittest.TestCase):
    def test_duplicate_key_is_error(self):
        issues = check(parse("A=1\nA=2\n"))
        self.assertIn(("error", "A"), levels(issues))

    def test_missing_equals_and_bad_key_are_errors(self):
        issues = check(parse("JUST_A_WORD\n9BAD=1\n"))
        self.assertEqual(sum(i.level == "error" for i in issues), 2)

    def test_unterminated_quote_is_error(self):
        self.assertIn(("error", "A"), levels(check(parse('A="oops\n'))))

    def test_empty_and_placeholder_warn(self):
        issues = check(parse("EMPTY=\nKEY=changeme\nOTHER=your-api-key\n"))
        self.assertIn(("warning", "EMPTY"), levels(issues))
        self.assertIn(("warning", "KEY"), levels(issues))
        self.assertIn(("warning", "OTHER"), levels(issues))

    def test_unquoted_spaces_and_hash_warn(self):
        issues = check(parse("NAME=My Shop\nPASS=abc#123\n"))
        self.assertIn(("warning", "NAME"), levels(issues))
        self.assertIn(("warning", "PASS"), levels(issues))

    def test_lowercase_key_is_info_only(self):
        issues = check(parse("debug=true\n"))
        self.assertEqual(levels(issues), [("info", "debug")])

    def test_example_missing_and_undocumented(self):
        env = parse("A=1\nEXTRA=2\n")
        example = parse("A=\nB=\n")
        issues = check(env, example)
        self.assertIn(("error", "B"), levels(issues))       # missing
        self.assertIn(("info", "EXTRA"), levels(issues))    # undocumented

    def test_example_empty_against_set_value_is_error(self):
        issues = check(parse("A=\n"), parse("A=filled\n"))
        self.assertIn(("error", "A"), levels(issues))

    def test_clean_file_has_no_issues(self):
        self.assertEqual(check(parse("A=1\nB=\"two words\"\n")), [])


class CliTests(unittest.TestCase):
    def run_cli(self, files, argv):
        with tempfile.TemporaryDirectory() as tmp:
            for name, text in files.items():
                Path(tmp, name).write_text(text)
            argv = [a.replace("{tmp}", tmp) for a in argv]
            buf = io.StringIO()
            with redirect_stdout(buf):
                code = env_doctor.main(argv)
            return code, buf.getvalue()

    def test_exit_codes(self):
        code, _ = self.run_cli({".env": "A=1\n"}, ["{tmp}/.env"])
        self.assertEqual(code, 0)
        code, _ = self.run_cli({".env": "A=\n"}, ["{tmp}/.env"])           # warning
        self.assertEqual(code, 0)
        code, _ = self.run_cli({".env": "A=\n"}, ["{tmp}/.env", "--strict"])
        self.assertEqual(code, 1)
        code, _ = self.run_cli({".env": "A=1\nA=2\n"}, ["{tmp}/.env"])     # error
        self.assertEqual(code, 1)
        code, _ = self.run_cli({}, ["{tmp}/nope.env"])                     # missing file
        self.assertEqual(code, 2)

    def test_values_never_printed(self):
        secret = "s3cr3t-value-12345"
        _, out = self.run_cli({".env": f"API_KEY={secret}\nAPI_KEY={secret}\n"},
                              ["{tmp}/.env"])
        self.assertNotIn(secret, out)

    def test_json_output(self):
        code, out = self.run_cli(
            {".env": "A=1\n", ".env.example": "A=\nB=\n"},
            ["{tmp}/.env", "--example", "{tmp}/.env.example", "--json"])
        data = json.loads(out)
        self.assertEqual(code, 1)
        self.assertEqual(data["errors"], 1)
        self.assertEqual(data["issues"][0]["key"], "B")


if __name__ == "__main__":
    unittest.main()
