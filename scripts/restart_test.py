"""Exercise the actual binary, loopback receiver, cold start and a restored DB."""
from collections import Counter
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import os
from pathlib import Path
import socket
import subprocess
from tempfile import TemporaryDirectory
from threading import Thread
import time

requests = []


class Hook(BaseHTTPRequestHandler):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        assert self.headers["Idempotency-Key"] == body["eventId"]
        requests.append((self.path, body["eventId"]))
        self.send_response(503 if self.path == "/retry" and requests.count(requests[-1]) == 1 else 204)
        self.end_headers()


def exercise(root, receiver):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        addr = "127.0.0.1:" + str(sock.getsockname()[1])
    env = dict(os.environ, TRACKER_ADDR=addr, TRACKER_URL="", TRACKER_TOKEN="", TRACKER_DATA=str(root / "first"))

    def cli(*args):
        return subprocess.check_output(["./board", *args], env=env, text=True)

    def call(op, **payload):
        return json.loads(cli("call", op, json.dumps(payload)))

    def deliveries(pid):
        return json.loads(cli("get", f"/api/projects/{pid}/reminders"))["deliveries"]

    def wait(predicate):
        deadline = time.monotonic() + 12
        while not predicate():
            if time.monotonic() > deadline:
                raise RuntimeError("delivery timeout")
            time.sleep(0.15)

    snapshot = root / "backup.sqlite"
    cli("start", "-paused", "-local-hooks")
    try:
        for title in ("Paper", "Experiment"):
            call("create_project", name=title)
        spec = dict(title="Review", firstAt="2021-01-01T12:00", localTime="09:00", timezone="UTC", board=True)
        call("save_rule", projectId=1, enabled=True, rule=dict(
            spec, frequency="days", interval=2, webhooks=[receiver + "/ok", receiver + "/retry"]
        ))
        call("save_rule", projectId=2, enabled=True, rule=dict(spec, frequency="weekly", weekdays=[1, 4]))
        assert not requests and not deliveries(1) and not deliveries(2)
    finally:
        cli("stop")
    cli("start", "-local-hooks")
    try:
        wait(lambda: any(d["lastResult"] == "HTTP 503" for d in deliveries(1)))
        assert len(deliveries(1)) == 3 and len(deliveries(2)) == 1
        cli("backup", str(snapshot))
    finally:
        cli("stop")
    env["TRACKER_DATA"] = str(root / "second")
    cli("restore", str(snapshot))
    cli("check")
    cli("start", "-local-hooks")
    try:
        wait(lambda: all(d["status"] == "sent" for d in deliveries(1)))
        assert sorted(d["attempts"] for d in deliveries(1)) == [1, 1, 2]
        assert [d["attempts"] for d in deliveries(2)] == [1]
        assert Counter(path for path, _ in requests) == {"/ok": 1, "/retry": 2}
        assert len({key for _, key in requests}) == 1
    finally:
        cli("stop")
    print("OK: two projects, two recent events, four targets, one retry with unchanged ID")


if __name__ == "__main__":
    with TemporaryDirectory() as tmp, HTTPServer(("127.0.0.1", 0), Hook) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            exercise(Path(tmp), f"http://127.0.0.1:{server.server_port}")
        finally:
            server.shutdown()
