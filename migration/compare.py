"""Compare two local APIs without logging personal content or requiring an export."""
import argparse
from collections import Counter
import json
from urllib.request import urlopen


def get(port, path=""):
    with urlopen(f"http://127.0.0.1:{port}/api/projects{path}", timeout=10) as response:
        return json.load(response)


def cards(board):
    return {
        task["id"]: (task["title"], status, task["category"], task["sortOrder"], sorted(task["waitingFor"]))
        for status, tasks in board["columns"].items()
        for task in tasks
    }


def check(a, b, key):
    if a != b:
        raise ValueError(f"Mismatch at {key}")


def compare(old, new):
    def pair(path, transform, key):
        a, b = [transform(get(port, path)) for port in (old, new)]
        check(a, b, path + " " + key)
        return a

    projects = pair("", lambda ps: {p["id"]: (p["name"], p["status"]) for p in ps}, "projects")
    totals = Counter()
    for pid in projects:
        root = f"/{pid}"
        tasks, _ = pair(root + "/board", lambda b: (cards(b), b["description"] or ""), "board")
        for tid in tasks:
            task = root + f"/tasks/{tid}"
            pair(task, lambda t: (t["title"], t["description"] or "", t["status"], t["version"], t["assignee"]), "details")
            history = pair(
                task + "/history",
                lambda rows: [(h["id"], h["fromStatus"] or None, h["toStatus"], h["note"]) for h in rows],
                "history",
            )
            totals.update(tasks=1, history=len(history))
        notes = pair(root + "/knowledge?limit=30", lambda ns: {n["id"]: (n["title"], n["kind"], n["revision"]) for n in ns}, "published notes")
        for nid in notes:
            pair(root + f"/knowledge/{nid}", lambda n: (n["content"], n["sourceTaskId"]), "content")
        edges = pair(
            root + "/dependencies",
            lambda g: {(e["taskId"], e["prerequisiteTaskId"]) for e in g["edges"]},
            "dependencies",
        )
        totals.update(projects=1, knowledge=len(notes), dependencies=len(edges))
    print("Matched", dict(totals))


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--old", type=int, default=18727)
    cli.add_argument("--new", type=int, default=18728)
    args = cli.parse_args()
    compare(args.old, args.new)
