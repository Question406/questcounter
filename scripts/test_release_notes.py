"""Release note tests use an isolated Git history and never contact GitHub."""

import os
import subprocess
import tempfile
import unittest
from pathlib import Path

import release_notes


class ReleaseNotesTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.addCleanup(os.chdir, Path.cwd())
        os.chdir(tmp.name)
        self.git("init", "-q")
        self.git("config", "user.name", "Test")
        self.git("config", "user.email", "test@example.com")
        self.git("commit", "--allow-empty", "-m", "Old change")
        self.git("tag", "-a", "v1.9.0", "-m", "Previous release")
        self.git("commit", "--allow-empty", "-m", "Fix [links](url) and <brackets>")
        self.git("tag", "v1.10.0-rc.1")
        self.git("tag", "v1.10.0")

    def git(self, *args):
        subprocess.run(
            ["git", "-c", "commit.gpgsign=false", "-c", "tag.gpgsign=false", *args],
            check=True,
            stdout=subprocess.DEVNULL,
        )

    def test_direct_changes_since_published_stable_tag(self):
        body = release_notes.notes("owner/repo", "v1.10.1", {"v1.9.0", "v1.10.0-rc.1"})
        self.assertNotIn("Old change", body)
        self.assertIn(r"Fix \[links\](url) and &lt;brackets&gt;", body)
        self.assertIn("/compare/v1.9.0...v1.10.1", body)
        for platform in ("darwin", "linux"):
            for arch in ("amd64", "arm64"):
                self.assertIn(f"/download/v1.10.1/board-{platform}-{arch}", body)
        self.assertIn("/download/v1.10.1/SHA256SUMS", body)

    def test_first_release_and_prerelease(self):
        body = release_notes.notes("owner/repo", "v1.10.0-rc.1", set())
        self.assertIn("Old change", body)
        self.assertIn("Verify version `1.10.0-rc.1`", body)
        self.assertNotIn("/compare/", body)

    def test_invalid_release_tags(self):
        for tag in ("1.2.3", "v1.2", "v01.2.3", "v1.2.3-rc.01", "v1.2.3/x", "v1.2.3\n"):
            with self.subTest(tag=tag), self.assertRaises(ValueError):
                release_notes.notes("owner/repo", tag, set())
