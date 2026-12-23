"""Serves this folder to a web browser.

    python3 tools/serve.py           only this computer can open it
    python3 tools/serve.py --phone   other devices on the same Wi-Fi can open it too
"""
import socket
import sys
import threading
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parent.parent
PORTS = range(8770, 8780)


class Handler(SimpleHTTPRequestHandler):
    def send_head(self):
        if "/." in unquote(self.path):  # keep .git and other hidden files private
            self.send_error(404)
            return None
        return super().send_head()

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")  # so a new version shows up at once
        super().end_headers()

    def log_message(self, *args):
        pass


def wifi_address():
    # Doesn't send anything: it only asks the system which address it would use.
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.connect(("192.0.2.1", 9))
        return s.getsockname()[0]


def main():
    phone = "--phone" in sys.argv
    for port in PORTS:
        try:
            server = ThreadingHTTPServer(("0.0.0.0" if phone else "127.0.0.1", port), partial(Handler, directory=ROOT))
            break
        except OSError:
            continue  # already in use, try the next one
    else:
        sys.exit("Could not start: ports 8770 to 8779 are all in use.")

    if phone:
        try:
            print(f"\nOn your phone, on the same Wi-Fi, open:\n\n    http://{wifi_address()}:{port}\n")
        except OSError:
            sys.exit("This computer is not connected to a network.")
    else:
        print(f"\nCounterpoint curriculum: http://localhost:{port}\n")
        if "--no-browser" not in sys.argv:
            threading.Timer(0.5, webbrowser.open, [f"http://localhost:{port}"]).start()
    print("Close this window to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


main()
