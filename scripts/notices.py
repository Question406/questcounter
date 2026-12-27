"""Refresh the embedded MIT license and collect upstream notices for the Go runtime, Go modules and npm production packages."""
from collections import defaultdict
from pathlib import Path
import json
import subprocess

Path("licenses/LICENSE-QuestCounter").write_bytes(Path("LICENSE").read_bytes())
groups = defaultdict(set)


def read(command, cwd="."):
    return subprocess.check_output(command, cwd=cwd, text=True).strip()


def collect(name, root):
    files = sorted(
        p for p in root.iterdir()
        if p.name.lower().startswith(("license", "licence", "copying", "notice"))
        and p.is_file()
    )
    # Both npm tarballs omit the monorepo's root license. This copy matches
    # remarkjs/remark-math commits 88a9497e1ede and d5d0660b1508.
    if not files and name in ("rehype-katex@7.0.1", "remark-math@6.0.0"):
        files = [Path("licenses/LICENSE-remark-math")]
    if not files:
        raise RuntimeError("No license file for " + name)
    for path in files:
        text = "\n".join(line.rstrip() for line in path.read_text().strip().splitlines())
        groups[text].add(name)


collect("Go", Path(read(["go", "env", "GOROOT"])))
fmt = "{{if .Module}}{{if not .Module.Main}}{{.Module.Path}} {{.Module.Version}} {{.Module.Dir}}{{end}}{{end}}"
for module in sorted(set(read(["go", "list", "-deps", "-f", fmt, "./cmd/board"]).splitlines())):
    if module:
        name, version, root = module.split(" ", 2)
        collect(name + "@" + version, Path(root))
for root in read(["npm", "ls", "--omit=dev", "--all", "--parseable"], "web").splitlines():
    path = Path(root)
    if path == Path("web").resolve():
        continue
    pkg = json.loads((path / "package.json").read_text())
    collect(pkg["name"] + "@" + pkg["version"], path)

with Path("licenses/DEPENDENCIES.txt").open("w") as out:
    for text, modules in sorted(groups.items(), key=lambda pair: sorted(pair[1])):
        out.write("\n".join(sorted(modules)) + "\n" + "=" * 72 + "\n" + text + "\n")
