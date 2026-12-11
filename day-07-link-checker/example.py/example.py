"""Demo: run the link checker against a tiny site served on localhost.

Starts a small HTTP server with a few pages (one good link, one 404,
one redirect), checks the site with --crawl, and prints the report.
No internet needed — run it with:  python example.py
"""

import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import link_checker

PAGES = {
    "/": """
        <html><body><h1>Demo site</h1>
          <a href="/about">About (works)</a>
          <a href="/old-page">Old page (redirects)</a>
          <a href="/deleted">Deleted page (404)</a>
          <a href="https://example.com">External link</a>
        </body></html>""",
    "/about": "<html><body><h1>About</h1><a href='/'>Home</a></body></html>",
}


class _Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/old-page":
            self.send_response(301)
            self.send_header("Location", "/about")
            self.end_headers()
            return
        body = PAGES.get(self.path)
        if body is None:
            self.send_response(404)
            self.end_headers()
            self.wfile.write(b"not found")
            return
        data = body.encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *args):
        pass


def main():
    server = ThreadingHTTPServer(("127.0.0.1", 0), _Handler)
    port = server.server_address[1]
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        start = f"http://127.0.0.1:{port}/"
        print(f"Crawling demo site at {start}\n")
        results = link_checker.crawl(start, max_depth=1)
        for result in results:
            print(link_checker.format_result(result))
        summary = link_checker.summarize(results)
        print(f"\nChecked {summary['total']} link(s): "
              f"{summary['ok']} ok, {summary['redirected']} redirected, "
              f"{summary['broken']} broken")
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    main()
