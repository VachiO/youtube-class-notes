#!/usr/bin/env python3
"""Build and query the small, reusable project memory index."""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import re
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any

from video_identity import youtube_video_id

from project_policy import ACTIVE_SEMESTER


PROJECT_ROOT = Path(__file__).resolve().parents[1]
CLASSES_DIR = PROJECT_ROOT / "classes"
COURSE_META_PATH = PROJECT_ROOT / "data" / "course-meta.json"
MEMORY_PATH = PROJECT_ROOT / "data" / "project-memory.json"
STATUS_PATH = PROJECT_ROOT / "exam-and-events-1-2569.md"
NEW_TERM_DATA = PROJECT_ROOT / "data" / ACTIVE_SEMESTER


def status_path(semester: str) -> Path:
    return STATUS_PATH if semester == "1-2569" else PROJECT_ROOT / f"exam-and-events-{semester}.md"


def memory_path(semester: str) -> Path:
    return MEMORY_PATH if semester == "1-2569" else NEW_TERM_DATA / "project-memory.json"
VIDEO_PATTERN = re.compile(r"video-(\d{2})(?:-v(\d+))?$")
REQUIRED_FILES = (
    "source.txt",
    "transcript-raw.txt",
    "transcript-original.txt",
    "transcript-revised.txt",
    "lecture-summary.txt",
    "processing-notes.txt",
)


def read_json(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {}
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(value, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


def relative(path: Path) -> str:
    return path.relative_to(PROJECT_ROOT).as_posix()


def plain_markdown(value: str) -> str:
    return value.replace("**", "").replace("`", "").strip()


def markdown_table(text: str, heading: str) -> list[dict[str, str]]:
    marker = f"## {heading}"
    if marker not in text:
        return []
    section = text.split(marker, 1)[1]
    lines = [line.strip() for line in section.splitlines()]
    table_lines: list[str] = []
    started = False
    for line in lines:
        if line.startswith("|"):
            table_lines.append(line)
            started = True
        elif started:
            break
    if len(table_lines) < 3:
        return []
    rows = [[plain_markdown(cell) for cell in line.strip("|").split("|")] for line in table_lines]
    headers = rows[0]
    return [dict(zip(headers, row)) for row in rows[2:] if len(row) == len(headers)]


def status_memory(semester: str = ACTIVE_SEMESTER) -> dict[str, Any]:
    path = status_path(semester)
    if not path.exists():
        return {"source": relative(path), "updated": "", "courses": [], "agenda": [], "schedule": []}
    text = path.read_text(encoding="utf-8")
    updated = re.search(r"^อัปเดตล่าสุด:\s*(.+)$", text, re.MULTILINE)
    courses = []
    for row in markdown_table(text, "สรุปทุกวิชา"):
        courses.append(
            {
                "code": row.get("วิชา", ""),
                "personalExamStatus": row.get("สถานะของผู้เรียน", ""),
                "exam": row.get("วันสอบ/รูปแบบที่ประกาศ", ""),
                "coursework": row.get("ควิซหรือคะแนนเก็บ", ""),
                "notes": row.get("สิ่งสำคัญอื่น", ""),
            }
        )
    agenda = [
        {
            "when": row.get("วันที่", ""),
            "courses": row.get("วิชา", ""),
            "action": row.get("ต้องทำอะไร", ""),
        }
        for row in markdown_table(text, "กำหนดการที่ต้องจับตาจากวันนี้")
    ]
    schedule = [
        {
            "day": row.get("วัน", ""),
            "time": row.get("เวลา", ""),
            "course": row.get("วิชา", ""),
            "room": row.get("ห้อง", ""),
        }
        for row in markdown_table(text, "ตารางเรียนประจำสัปดาห์")
    ]
    return {
        "source": relative(path),
        "updated": updated.group(1).strip() if updated else "",
        "courses": courses,
        "agenda": agenda,
        "schedule": schedule,
    }


def source_values(path: Path) -> dict[str, str]:
    if not path.exists():
        return {}
    values = {}
    for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
        if ":" in line:
            key, value = line.split(":", 1)
            values[key.strip().lower()] = value.strip()
    return values


def utf8_problem(path: Path) -> str | None:
    try:
        path.read_text(encoding="utf-8")
    except UnicodeDecodeError:
        return f"invalid UTF-8: {path.name}"
    return None


def digest(path: Path) -> str | None:
    if not path.exists() or path.stat().st_size == 0:
        return None
    return hashlib.sha256(path.read_bytes()).hexdigest()


def task_records(only: set[str] | None = None, exclude: set[str] | None = None) -> list[dict[str, Any]]:
    records = []
    if not CLASSES_DIR.exists():
        return records
    for video_dir in sorted(CLASSES_DIR.glob("*/*/video-*")):
        if not video_dir.is_dir() or not VIDEO_PATTERN.fullmatch(video_dir.name):
            continue
        subject = video_dir.parent.parent.name
        if (only is not None and subject not in only) or (exclude and subject in exclude):
            continue
        class_date = video_dir.parent.name
        problems = []
        for name in REQUIRED_FILES:
            path = video_dir / name
            if not path.exists():
                problems.append(f"missing {name}")
            elif path.stat().st_size == 0:
                problems.append(f"empty {name}")
            else:
                problem = utf8_problem(path)
                if problem:
                    problems.append(problem)
        chunks_dir = video_dir / "chunks"
        if not chunks_dir.is_dir():
            problems.append("missing chunks/")
        else:
            originals = sorted(chunks_dir.glob("original-chunk-*.txt"))
            revised = sorted(chunks_dir.glob("revised-chunk-*.txt"))
            summaries = sorted(chunks_dir.glob("summary-chunk-*.txt"))
            if not originals:
                problems.append("missing original chunks")
            if not revised:
                problems.append("missing revised chunks")
            if not summaries:
                problems.append("missing summary chunks")
            original_ids = {path.stem.removeprefix("original-chunk-") for path in originals}
            revised_ids = {path.stem.removeprefix("revised-chunk-") for path in revised}
            missing_revised = sorted(original_ids - revised_ids)
            if missing_revised:
                problems.append("original chunks without revised match: " + ", ".join(missing_revised))
            for path in originals + revised + summaries:
                problem = utf8_problem(path)
                if problem:
                    problems.append(f"{path.parent.name}/{problem}")
        source = source_values(video_dir / "source.txt")
        if source.get("subject") and source["subject"] != subject:
            problems.append(f"source subject is {source['subject']}, folder is {subject}")
        if source.get("class date") and source["class date"] != class_date:
            problems.append(f"source date is {source['class date']}, folder is {class_date}")
        url = source.get("url", "")
        records.append(
            {
                "path": relative(video_dir),
                "subject": subject,
                "date": class_date,
                "video": video_dir.name,
                "sourceUrl": url,
                "sourceId": youtube_video_id(url),
                "revisedHash": digest(video_dir / "transcript-revised.txt"),
                "problems": problems,
            }
        )
    return records


def duplicate_groups(records: list[dict[str, Any]]) -> dict[str, list[dict[str, Any]]]:
    sources: dict[str, list[dict[str, Any]]] = defaultdict(list)
    contents: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for record in records:
        if record["sourceId"]:
            sources[record["sourceId"]].append(record)
        if record["revisedHash"]:
            contents[record["revisedHash"]].append(record)

    reprocessed = []
    conflicts = []
    for source_id, group in sources.items():
        if len(group) < 2:
            continue
        placements = {(item["subject"], item["date"], re.sub(r"-v\d+$", "", item["video"])) for item in group}
        result = {"sourceId": source_id, "paths": [item["path"] for item in group]}
        (reprocessed if len(placements) == 1 else conflicts).append(result)

    content = [
        {"sha256": value, "paths": [item["path"] for item in group]}
        for value, group in contents.items()
        if len(group) > 1
    ]
    return {"reprocessed": reprocessed, "conflicts": conflicts, "identicalTranscripts": content}


def build_memory(semester: str = ACTIVE_SEMESTER) -> dict[str, Any]:
    new_meta = read_json(NEW_TERM_DATA / "course-meta.json")
    if semester == ACTIVE_SEMESTER:
        if not new_meta:
            raise SystemExit("No course metadata for the active semester")
        meta = new_meta
        records = task_records(only=set(meta))
    else:
        meta = {code: item for code, item in read_json(COURSE_META_PATH).items() if code not in new_meta}
        records = task_records(exclude=set(new_meta))
    courses = []
    subjects = sorted(set(meta) | {record["subject"] for record in records})
    for subject in subjects:
        subject_records = [record for record in records if record["subject"] == subject]
        dates = sorted({record["date"] for record in subject_records}, reverse=True)
        courses.append(
            {
                "code": subject,
                "title": meta.get(subject, {}).get("title", subject),
                "personalExamStatus": "ไม่สอบ" if meta.get(subject, {}).get("noExam") is True else "สอบ",
                "taskCount": len(subject_records),
                "completeCount": sum(not record["problems"] for record in subject_records),
                "latestClassDate": dates[0] if dates else None,
                "classDates": dates,
                "readmePath": f"readme-{subject}.md",
                "hintPath": f"hint-{subject}.md",
            }
        )
    issues = [{"path": record["path"], "problems": record["problems"]} for record in records if record["problems"]]
    memory = {
        "schemaVersion": 1,
        "generatedAt": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "semester": semester.replace("-", "/"),
        "totals": {
            "taskFolders": len(records),
            "complete": len(records) - len(issues),
            "needsAttention": len(issues),
        },
        "courses": courses,
        "status": status_memory(semester),
        "issues": issues,
        "duplicates": duplicate_groups(records),
    }
    write_json(memory_path(semester), memory)
    return memory


def load_memory(semester: str = ACTIVE_SEMESTER) -> dict[str, Any]:
    path = memory_path(semester)
    if not path.exists():
        raise SystemExit(f"Project memory is missing. Run: python scripts/project_memory.py --semester {semester} build")
    return read_json(path)


def print_json(value: Any) -> None:
    print(json.dumps(value, ensure_ascii=False, indent=2))


def query_course(memory: dict[str, Any], code: str) -> None:
    code = code.upper()
    course = next((item for item in memory["courses"] if item["code"] == code), None)
    status = next((item for item in memory["status"]["courses"] if item["code"] == code), None)
    if not course:
        raise SystemExit(f"Unknown course: {code}")
    print_json({"catalog": course, "currentStatus": status, "source": memory["status"]["source"]})


def find_lines(query: str, semester: str = ACTIVE_SEMESTER) -> None:
    query_lower = query.casefold()
    paths = [status_path(semester)]
    new_courses = read_json(NEW_TERM_DATA / "course-meta.json")
    for note_type in ("readme", "hint"):
        for path in sorted(PROJECT_ROOT.glob(f"{note_type}-POL*.md")):
            subject = path.stem.split("-", 1)[1]
            if (subject in new_courses) == (semester == ACTIVE_SEMESTER):
                paths.append(path)
    found = False
    for path in paths:
        if not path.exists():
            continue
        for number, line in enumerate(path.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
            if query_lower in line.casefold():
                print(f"{relative(path)}:{number}: {line.strip()}")
                found = True
    if not found:
        print("No match in compact project memory. Search lecture summaries next; transcripts are the last resort.")


def find_video(value: str) -> None:
    source_id = youtube_video_id(value) or (value if re.fullmatch(r"[A-Za-z0-9_-]{6,}", value) else None)
    if not source_id:
        raise SystemExit("Provide a YouTube URL or video ID")
    matches = []
    for source_path in sorted(CLASSES_DIR.glob("*/*/video-*/source.txt")):
        url = source_values(source_path).get("url", "")
        if youtube_video_id(url) == source_id:
            matches.append(relative(source_path.parent))
    print_json({"sourceId": source_id, "matches": matches, "count": len(matches)})


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--semester", choices=("1-2569", ACTIVE_SEMESTER), default=ACTIVE_SEMESTER)
    subparsers = parser.add_subparsers(dest="command")
    subparsers.add_parser("build", help="Rebuild data/project-memory.json")
    subparsers.add_parser("summary", help="Show compact project totals and course statuses")
    course_parser = subparsers.add_parser("course", help="Show one course only")
    course_parser.add_argument("code")
    subparsers.add_parser("agenda", help="Show upcoming dates and actions")
    subparsers.add_parser("health", help="Show missing, empty, or invalid files")
    subparsers.add_parser("duplicates", help="Show reprocessed and conflicting duplicates")
    video_parser = subparsers.add_parser("video", help="Find every task folder for one YouTube video")
    video_parser.add_argument("url_or_id")
    find_parser = subparsers.add_parser("find", help="Search only compact course memory files")
    find_parser.add_argument("text")
    args = parser.parse_args()

    command = args.command or "build"
    if command == "build":
        memory = build_memory(args.semester)
        print(
            f"Wrote {relative(memory_path(args.semester))}: {memory['totals']['taskFolders']} tasks, "
            f"{memory['totals']['needsAttention']} need attention"
        )
        return
    if command == "find":
        find_lines(args.text, args.semester)
        return
    if command == "video":
        find_video(args.url_or_id)
        return
    memory = load_memory(args.semester)
    if command == "summary":
        print_json({"generatedAt": memory["generatedAt"], "totals": memory["totals"], "courses": memory["courses"]})
    elif command == "course":
        query_course(memory, args.code)
    elif command == "agenda":
        print_json({"updated": memory["status"]["updated"], "agenda": memory["status"]["agenda"]})
    elif command == "health":
        print_json({"totals": memory["totals"], "issues": memory["issues"]})
    elif command == "duplicates":
        print_json(memory["duplicates"])


if __name__ == "__main__":
    main()
