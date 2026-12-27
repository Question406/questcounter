"""Summarize Go coverage profiles by covered statements, including package changes."""

import argparse
from dataclasses import dataclass
from pathlib import Path


@dataclass
class Counts:
    covered: int = 0
    total: int = 0

    def percent(self):
        return self.covered * 100 / self.total

    def display(self):
        return f"{self.percent():.2f}%" if self.total else "—"


def profile(lines):
    rows = iter(lines)
    if next(rows, "").strip() not in ("mode: set", "mode: count", "mode: atomic"):
        raise ValueError("Expected a Go coverage profile")
    packages = {}
    for row in rows:
        location, size, hits = row.rsplit(maxsplit=2)
        package = location.rsplit(":", 1)[0].rsplit("/", 1)[0]
        package = package.removeprefix("github.com/Question406/questcounter/")
        counts = packages.setdefault(package, Counts())
        counts.total += int(size)
        if int(hits) > 0:
            counts.covered += int(size)
    if not any(item.total for item in packages.values()):
        raise ValueError("No statements in Go coverage profile")
    return packages


def total(packages):
    return Counts(sum(c.covered for c in packages.values()), sum(c.total for c in packages.values()))


def report(current, base=None):
    rows = ["## Go statement coverage", ""]
    if base is None:
        rows.append("No comparison profile was available for this run.\n")
    rows.extend([
        "| Package | Base | Current | Change (pp) | Covered / total |",
        "| --- | ---: | ---: | ---: | ---: |",
    ])

    def append(name, before, after):
        change = "—"
        if before.total and after.total:
            change = f"{after.percent() - before.percent():+.2f}"
        elif base is not None and before.total != after.total:
            change = "Added" if after.total else "Removed"
        statements = f"{after.covered} / {after.total}" if after.total else "—"
        rows.append(f"| {name} | {before.display()} | {after.display()} | {change} | {statements} |")

    previous = base or {}
    append("**Total**", total(previous), total(current))
    for name in sorted(previous.keys() | current.keys()):
        append(f"`{name}`", previous.get(name, Counts()), current.get(name, Counts()))
    return "\n".join(rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("current", type=Path)
    parser.add_argument("--base", type=Path)
    args = parser.parse_args()
    current = profile(args.current.read_text().splitlines())
    base = profile(args.base.read_text().splitlines()) if args.base else None
    print(report(current, base))


if __name__ == "__main__":
    main()
