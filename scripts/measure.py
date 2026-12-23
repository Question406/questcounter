"""Measure the standalone server with an isolated DB and one two-target reminder."""
import gzip
import json
import os
from pathlib import Path
import socket
import statistics
import subprocess
import tempfile
from threading import Event, Thread
import time
from http.server import BaseHTTPRequestHandler, HTTPServer

delivered = Event()


class Receiver(BaseHTTPRequestHandler):
    def do_POST(self):
        payload = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if self.headers["Idempotency-Key"] != payload["eventId"]:
            self.send_error(400)
            return
        time.sleep(0.25)
        self.send_response(204)
        self.end_headers()
        delivered.set()


def measure(path):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        addr = "127.0.0.1:" + str(sock.getsockname()[1])
    env = dict(os.environ, TRACKER_ADDR=addr, TRACKER_URL="", TRACKER_TOKEN="", TRACKER_DATA=path)

    def cli(*args):
        return subprocess.check_output(["./board", *args], env=env, text=True)

    def rss():
        return int(subprocess.check_output(["ps", "-o", "rss=", "-p", pid]))

    server = HTTPServer(("127.0.0.1", 0), Receiver)
    Thread(target=server.serve_forever, daemon=True).start()
    cli("start", "-local-hooks")
    try:
        pid = (Path(path) / "server.pid").read_text()
        cli("call", "create_project", '{"name":"Measurement"}')
        time.sleep(5)
        idle = [rss() for _ in range(5)]
        rule = dict(title="Test", firstAt="2025-01-01T00:00", timezone="UTC",
                    frequency="once", localTime="00:00", board=True,
                    webhooks=[f"http://127.0.0.1:{server.server_port}/test"])
        cli("call", "save_rule", json.dumps(dict(projectId=1, enabled=True, rule=rule)))
        samples = []
        deadline = time.monotonic() + 8
        while not delivered.wait(0.02) and time.monotonic() < deadline:
            samples.append(rss())
        time.sleep(0.15)
        samples.append(rss())
        logs = json.loads(cli("get", "/api/projects/1/reminders"))["deliveries"]
        if len(logs) != 2 or not all(d["status"] == "sent" for d in logs):
            raise RuntimeError("delivery failed")
        print("idle RSS KiB (median)", statistics.median(idle))
        print("reminder RSS KiB (sample maximum)", max(samples), "samples", len(samples))
    finally:
        cli("stop")
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    print("board bytes", Path("board").stat().st_size)
    assets = [p.read_bytes() for p in Path("web/dist").rglob("*") if p.is_file()]
    if assets:
        print("assets bytes", sum(map(len, assets)), "gzip bytes", sum(len(gzip.compress(a, mtime=0)) for a in assets))
    with tempfile.TemporaryDirectory() as tmp:
        measure(tmp)
