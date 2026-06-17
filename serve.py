#!/usr/bin/env python3
"""Local development server for NP-Complete Dailies.

Serves the folder over HTTP with no-cache headers so edits show up on a plain
refresh. This is a DEV convenience only — production is served as static files
(e.g. by Vercel), which applies its own caching/security headers (see
vercel.json). Share links resolve from the page's own URL, so nothing here
needs to know the public hostname.

Usage:
    python serve.py [port]        # default port 8000
"""
import sys
import os
from http.server import HTTPServer, SimpleHTTPRequestHandler


class DevHandler(SimpleHTTPRequestHandler):
    """Static handler that disables caching so local edits are picked up."""

    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".svg": "image/svg+xml",
        ".json": "application/json",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()

    def log_message(self, fmt, *args):  # quieter, still useful
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    here = os.path.dirname(os.path.abspath(__file__))
    os.chdir(here)

    print(f"NP-Complete Dailies (dev) serving at http://localhost:{port}/")
    print("Press Ctrl+C to stop.")

    httpd = HTTPServer(("0.0.0.0", port), DevHandler)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
