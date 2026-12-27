"""Render a tap formula from exactly the four release executables."""

import hashlib
import os
import re
from pathlib import Path

from release_notes import TAG


def formula(directory, repo, tag):
    if not TAG.fullmatch(tag) or not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repo):
        raise ValueError("Invalid repository or version tag")
    url = f"https://github.com/{repo}"
    lines = [
        "class Questcounter < Formula",
        '  desc "Personal project board with a browser UI and CLI"',
        f'  homepage "{url}"',
        f'  version "{tag[1:]}"',
        '  license "MIT"',
    ]
    for platform, target in [("macos", "darwin"), ("linux", "linux")]:
        lines.extend(["", f"  on_{platform} do"])
        for cpu, arch in [("arm", "arm64"), ("intel", "amd64")]:
            name = f"board-{target}-{arch}"
            digest = hashlib.sha256((directory / name).read_bytes()).hexdigest()
            lines.extend([
                f"    on_{cpu} do",
                f'      url "{url}/releases/download/{tag}/{name}", using: :nounzip',
                f'      sha256 "{digest}"',
                "    end",
            ])
        lines.append("  end")
    return "\n".join(lines) + """

  def install
    bin.install Dir["board-*"].fetch(0) => "board"
    chmod 0755, bin/"board"
    bin.install_symlink "board" => "questcounter"
    generate_completions_from_executable(bin/"board", "completion", shells: [:bash, :zsh, :fish])
  end

  test do
    assert_match version.to_s, shell_output("#{bin}/board version")
    assert_match "create_project", shell_output("#{bin}/questcounter tools")
  end
end"""


if __name__ == "__main__":
    print(formula(Path("release"), os.environ["GITHUB_REPOSITORY"], os.environ["TAG"]))
