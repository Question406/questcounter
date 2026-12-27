import hashlib
import tempfile
import unittest
from pathlib import Path

from homebrew import formula


class FormulaTest(unittest.TestCase):
    def test_platforms_and_checksums(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            files = [f"board-{os}-{arch}" for os in ("linux", "darwin") for arch in ("amd64", "arm64")]
            for name in files:
                (root / name).write_bytes(name.encode())
            text = formula(root, "owner/repo", "v1.2.3")
            self.assertIn('license "MIT"', text)
            for name in files:
                self.assertIn(f"/download/v1.2.3/{name}", text)
                self.assertIn(hashlib.sha256(name.encode()).hexdigest(), text)
            (root / files[0]).unlink()
            with self.assertRaises(FileNotFoundError):
                formula(root, "owner/repo", "v1.2.3")
