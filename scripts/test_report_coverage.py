import unittest

from report_coverage import Counts, profile, report


class CoverageTest(unittest.TestCase):
    def test_statement_counts_are_weighted_and_hits_are_boolean(self):
        current = profile([
            "mode: atomic",
            "github.com/Question406/questcounter/internal/a/f.go:3.1,4.1 9 12",
            "github.com/Question406/questcounter/internal/a/g.go:1.1,2.1 1 0",
            "github.com/Question406/questcounter/internal/b/f.go:2.2,4.1 2 0",
        ])
        before = {"internal/a": Counts(4, 5), "internal/b": Counts(1, 2)}
        text = report(current, before)
        self.assertIn("**Total** | 71.43% | 75.00% | +3.57 | 9 / 12", text)
        self.assertIn("`internal/a` | 80.00% | 90.00% | +10.00", text)
        self.assertIn("`internal/b` | 50.00% | 0.00% | -50.00", text)

    def test_changes_in_package_set(self):
        text = report({"a": Counts(0, 2)}, {"b": Counts(1, 3)})
        self.assertIn("`a` | — | 0.00% | Added", text)
        self.assertIn("`b` | 33.33% | — | Removed", text)

    def test_no_base_does_not_imply_a_gain(self):
        text = report(profile(["mode: set", "a/b.go:1.1,2.2 1 1"]))
        self.assertIn("No comparison profile", text)
        self.assertIn("**Total** | — | 100.00% | —", text)
        self.assertNotIn("Added", text)

    def test_rejects_invalid_or_empty_profiles(self):
        for lines in ([], ["mode: count"], ["other"], ["mode: set", "bad row"]):
            with self.subTest(lines=lines), self.assertRaises(ValueError):
                profile(lines)
