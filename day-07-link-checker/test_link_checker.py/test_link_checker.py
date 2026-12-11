"""Tests for link_checker.py — all against a local HTTP server, no internet."""

import json
import os
import subprocess
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import link_checker

ROUTES = {
    "/": (200, "text/html", """
        <html><body>
          <a href="/ok">ok</a>
          <a href="/missing">missing</a>
          <a href="/redirect">redirect</a>
          <a href="/page2">page 2</a>
          <a href="mailto:someone@example.com">mail</a>
          <a href="javascript:void(0)">js</a>
          <a href="#section">anchor</a>
          <img src="/logo.png">
        </body></html>"""),
    "/page2": (200, "text/html", """
        <html><body>
          <a href="/">home</a>
          <a href="/gone">gone</a>
        </body></html>"""),
    "/ok": (200, "text/html", "<html><body>fine</body></html>"),
    "/logo.png": (200, "image/png", "fake-png-bytes"),
    "/redirect": (302, "text/html", ""),
    "/missing": (404, "text/html", "not here"),
    "/gone": (410, "text/html", "gone for good"),
}


class _Handler(BaseHTTPRequestHandler):
    def _serve(self):
        status, content_type, body = ROUTES.get(
            self.path, (404, "text/html", "unknown"))
        if self.path == "/redirect":
            self.send_response(302)
            self.send_header("Location", "/ok")
            self.end_headers()
            return
        if self.command == "HEAD" and self.path == "/ok":
            # Some servers refuse HEAD — make sure the GET fallback works.
            self.send_response(405)
            self.end_headers()
            return
        data = body.encode()
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    do_GET = _serve
    do_HEAD = _serve

    def log_message(self, *args):
        pass


class LinkCheckerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), _Handler)
        cls.port = cls.server.server_address[1]
        cls.thread = threading.Thread(target=cls.server.serve_forever,
                                      daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def url(self, path):
        return f"http://127.0.0.1:{self.port}{path}"

    # -- link extraction -------------------------------------------------
    def test_extract_links_resolves_and_filters(self):
        html = ROUTES["/"][2]
        links = link_checker.extract_links(html, self.url("/"))
        self.assertEqual(links, [
            self.url("/logo.png"),
            self.url("/missing"),
            self.url("/ok"),
            self.url("/page2"),
            self.url("/redirect"),
        ])

    def test_extract_links_skips_non_http(self):
        html = ('<a href="mailto:a@b.c">m</a>'
                '<a href="tel:+123">t</a>'
                '<a href="javascript:void(0)">j</a>'
                '<a href="#only">a</a>'
                '<a href="/page">p</a>')
        self.assertEqual(link_checker.extract_links(html, self.url("/")),
                         [self.url("/page")])

    def test_extract_links_strips_fragments(self):
        html = '<a href="/ok#top">x</a><a href="/ok">y</a>'
        self.assertEqual(link_checker.extract_links(html, self.url("/")),
                         [self.url("/ok")])

    # -- single URL checks ----------------------------------------------
    def test_check_url_ok(self):
        result = link_checker.check_url(self.url("/page2"))
        self.assertEqual(result["status"], 200)
        self.assertFalse(link_checker.is_broken(result))

    def test_check_url_head_fallback_to_get(self):
        # /ok refuses HEAD with 405; the checker must fall back to GET.
        result = link_checker.check_url(self.url("/ok"))
        self.assertEqual(result["status"], 200)
        self.assertFalse(link_checker.is_broken(result))

    def test_check_url_broken(self):
        result = link_checker.check_url(self.url("/missing"))
        self.assertEqual(result["status"], 404)
        self.assertTrue(link_checker.is_broken(result))

    def test_check_url_follows_redirect(self):
        result = link_checker.check_url(self.url("/redirect"))
        self.assertEqual(result["status"], 200)
        self.assertTrue(result["redirected"])
        self.assertEqual(result["final_url"], self.url("/ok"))
        self.assertFalse(link_checker.is_broken(result))

    def test_check_url_connection_error(self):
        # Port 1 on localhost refuses connections.
        result = link_checker.check_url("http://127.0.0.1:1/nope",
                                        timeout=2)
        self.assertIsNotNone(result["error"])
        self.assertTrue(link_checker.is_broken(result))

    # -- batch checks ----------------------------------------------------
    def test_check_urls_dedupes_and_keeps_order(self):
        urls = [self.url("/ok"), self.url("/missing"), self.url("/ok")]
        results = link_checker.check_urls(urls)
        self.assertEqual([r["url"] for r in results],
                         [self.url("/missing"), self.url("/ok")])
        self.assertEqual([r["status"] for r in results], [404, 200])

    def test_summarize(self):
        results = [
            {"status": 200, "error": None, "redirected": False},
            {"status": 200, "error": None, "redirected": True},
            {"status": 404, "error": None, "redirected": False},
            {"status": None, "error": "boom", "redirected": False},
        ]
        self.assertEqual(link_checker.summarize(results), {
            "total": 4, "ok": 2, "redirected": 1, "broken": 2, "errors": 1,
        })

    # -- crawling ---------------------------------------------------------
    def test_crawl_finds_broken_links_across_pages(self):
        results = link_checker.crawl(self.url("/"), max_depth=2)
        by_url = {r["url"]: r for r in results}
        self.assertEqual(by_url[self.url("/missing")]["status"], 404)
        self.assertEqual(by_url[self.url("/gone")]["status"], 410)
        self.assertEqual(by_url[self.url("/ok")]["status"], 200)
        self.assertEqual(by_url[self.url("/redirect")]["status"], 200)
        self.assertTrue(by_url[self.url("/redirect")]["redirected"])
        self.assertIn(self.url("/logo.png"), by_url)

    def test_crawl_respects_max_depth(self):
        # Depth 0: only links on the start page — /gone lives on /page2,
        # so it must not appear.
        results = link_checker.crawl(self.url("/"), max_depth=0)
        urls = {r["url"] for r in results}
        self.assertNotIn(self.url("/gone"), urls)
        self.assertIn(self.url("/missing"), urls)

    # -- CLI --------------------------------------------------------------
    def _run_cli(self, *args):
        script = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                              "link_checker.py")
        return subprocess.run([sys.executable, script, *args],
                              capture_output=True, text=True, timeout=30)

    def test_cli_exit_code_and_json_report(self):
        with tempfile.TemporaryDirectory() as tmp:
            report = os.path.join(tmp, "report.json")
            proc = self._run_cli(self.url("/ok"), self.url("/missing"),
                                 "--json", report, "--exit-code")
            self.assertEqual(proc.returncode, 1)
            self.assertIn("BROKEN  404", proc.stdout)
            self.assertIn("OK      200", proc.stdout)
            self.assertIn("2 link(s)", proc.stdout)
            with open(report, encoding="utf-8") as handle:
                data = json.load(handle)
            self.assertEqual(data["summary"]["broken"], 1)
            self.assertEqual(data["summary"]["total"], 2)

    def test_cli_all_ok_exits_zero(self):
        proc = self._run_cli(self.url("/ok"), "--exit-code")
        self.assertEqual(proc.returncode, 0)
        self.assertIn("0 broken", proc.stdout)

    def test_cli_file_input(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "urls.txt")
            with open(path, "w", encoding="utf-8") as handle:
                handle.write(f"# comment\n{self.url('/ok')}\n"
                             f"{self.url('/missing')}\n")
            proc = self._run_cli("--file", path)
            self.assertIn("BROKEN  404", proc.stdout)
            self.assertIn("OK      200", proc.stdout)


if __name__ == "__main__":
    unittest.main()
