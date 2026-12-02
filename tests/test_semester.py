"""Smoke-test semester isolation using the real builders and archive parser."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import processing_status


class SemesterTests(unittest.TestCase):
    def test_new_index_keeps_empty_courses_and_excludes_old_lectures(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            shutil.copytree(ROOT / "scripts", root / "scripts")
            data = root / "data" / "2-2569"
            data.mkdir(parents=True)
            shutil.copy2(ROOT / "data" / "project-policy.json", root / "data")
            (data / "course-meta.json").write_text(
                '{"POL2200":{"title":"Course 1"},"POL2110":{"title":"Course 2"}}',
                encoding="utf-8",
            )
            for course, date in (("POL2200", "2026-11-23"), ("POL3128", "2026-09-21")):
                path = root / "classes" / course / date / "video-01"
                path.mkdir(parents=True)
                (path / "lecture-summary.txt").write_text("summary", encoding="utf-8")
            result = subprocess.run(
                [sys.executable, "scripts/build_site_index.py"],
                cwd=root, capture_output=True, text=True,
            )
            index = data / "site-index.json"
            self.assertTrue(index.is_file(), result.stderr or result.stdout)
            self.assertFalse((root / "data" / "site-index.json").exists())
            payload = json.loads(index.read_text(encoding="utf-8"))
            self.assertEqual(
                {item["code"]: item["lectureCount"] for item in payload["subjects"]},
                {"POL2200": 1, "POL2110": 0},
            )
            self.assertEqual([item["subject"] for item in payload["lectures"]], ["POL2200"])

    def test_archive_date_links_continue_through_calendar_year_rollover(self):
        archive = "https://sites.google.com/rumail.ru.ac.th/2-2569"
        parser = processing_status.DateLinks(archive)
        parser.feed(
            '<a href="/rumail.ru.ac.th/1-2569/tapes/21969">21/9/69</a>'
            '<a href="/rumail.ru.ac.th/2-2569/tapes/231169"><span>23/11/69</span></a>'
            '<a href="/rumail.ru.ac.th/2-2569/tapes/040170">4/1/70</a>'
        )
        self.assertEqual(list(parser.links.values()), ["23/11/69", "4/1/70"])


if __name__ == "__main__":
    unittest.main()
