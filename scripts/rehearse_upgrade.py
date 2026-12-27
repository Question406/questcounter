"""Rehearse a verified upgrade on synthetic data in the Linux release job."""

import json
import os
import secrets
import socket
import subprocess
import sys
import tempfile
import time
from contextlib import contextmanager
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen


def address():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return "127.0.0.1:" + str(sock.getsockname()[1])


def cli(binary, data, *args):
    env = {**ENV, "TRACKER_DATA": str(data)}
    return subprocess.check_output([binary, *args], env=env, text=True)


@contextmanager
def server(binary, data, *flags):
    proc = subprocess.Popen([binary, "serve", *flags], env={**ENV, "TRACKER_DATA": str(data)})
    try:
        for _ in range(100):
            if proc.poll() is not None:
                raise RuntimeError("Board exited during startup")
            try:
                with urlopen(URL + "/api/health/ready", timeout=1) as response:
                    health = json.load(response)
                    break
            except OSError:
                time.sleep(0.1)
        else:
            raise RuntimeError("Board never became ready")
        yield health
    finally:
        proc.terminate()
        proc.wait(timeout=20)


def rehearse(root, previous, candidate):
    old, new, snapshot = root / "old", root / "restored", root / "before.sqlite"
    with server(previous, old, "-paused") as before:
        project = json.loads(cli(previous, old, "call", "create_project", '{"name":"Migration fixture"}'))
        task = {"projectId": project["id"], "title": "Preserved task"}
        cli(previous, old, "call", "quick_add", json.dumps(task))
        cli(previous, old, "backup", snapshot)
    cli(candidate, new, "restore", snapshot)
    admin = address()
    with server(candidate, new, "-admin-addr", admin, "-pprof", "-backup-every", "1h",
                "-log-format", "json") as after:
        assert after["version"] == os.environ["TAG"][1:]
        assert json.loads(cli(candidate, new, "get", "/api/projects"))[0]["name"] == "Migration fixture"
        detail = json.loads(cli(candidate, new, "get", "/api/projects/1/tasks/1"))
        assert "Preserved task" in json.dumps(detail)
        cli(candidate, new, "doctor")
        with urlopen(URL + "/api/health") as response:
            assert response.headers.get("X-Request-ID")
        for path, marker in [("/metrics", b"questcounter_sqlite_up 1"), ("/debug/pprof/", b"goroutine")]:
            request = Request("http://" + admin + path)
            try:
                urlopen(request)
            except HTTPError as error:
                assert error.code == 401
            else:
                raise RuntimeError("Unprotected diagnostics")
            request.add_header("Authorization", "Bearer " + ENV["TRACKER_ADMIN_TOKEN"])
            with urlopen(request, timeout=4) as response:
                assert marker in response.read()
    cli(candidate, new, "check")
    auto, = (new / "backups").glob("*/*.sqlite")
    cli(candidate, root / "recovered", "restore", auto)
    cli(candidate, root / "recovered", "check")
    print(f'Verified migration and scheduled backup from {before["version"]} to {after["version"]}')


if __name__ == "__main__":
    if not sys.platform.startswith("linux") or os.getenv("GITHUB_ACTIONS") != "true":
        raise SystemExit("This rehearsal requires a Linux Actions runner")
    ENV = {k: v for k, v in os.environ.items() if not k.startswith(("TRACKER_", "GH_"))}
    ENV.update(TRACKER_ADDR=address(), TRACKER_ADMIN_TOKEN=secrets.token_hex(24))
    URL = "http://" + ENV["TRACKER_ADDR"]
    with tempfile.TemporaryDirectory(prefix="qc-upgrade-") as folder:
        rehearse(Path(folder), Path(sys.argv[1]).resolve(), Path("release/board-linux-amd64").resolve())
