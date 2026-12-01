# Processing Workflow

This file is the canonical workflow for every machine that clones this repo.

## One-time setup on a new machine

Use Python 3.11 or newer.

```powershell
git clone https://github.com/VachiO/youtube-class-notes.git
cd youtube-class-notes
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python scripts\check_environment.py
```

On macOS or Linux, activate the virtual environment with:

```bash
source .venv/bin/activate
```

The check command must pass before processing a video.

## Scheduled automation state

Scheduled Codex jobs use `scripts/automation_state.py` to keep a local lifecycle record and per-video lock. The generated state under `data/` is intentionally local and ignored by Git, so routine checks do not create commits. Do not delete it while an automated lecture task is active.

## Normal process command

Use a separate Codex chat per video and launch it with `gpt-6.2-sol`
and `high` reasoning. Status or coordination may discover more than one video.

When the user says:

```text
process <youtube-url> as "<subject>" from <dd.mm.yyyy>
```

Use the course list and source for the applicable term in AGENTS.md. The active
term 2/2569 uses [the 2/2569 archive](https://sites.google.com/rumail.ru.ac.th/2-2569).
For natural-language freshness questions and catch-up commands, follow PROJECT_UPDATES.md.

Process the video end to end using the same repo scripts and prompts:

```powershell
python scripts\init_task.py --url "<youtube-url>" --subject "<subject>" --date "<dd.mm.yyyy>"
python scripts\get_youtube_transcript.py --url "<youtube-url>" --task-dir "<task-dir>"
python scripts\split_text.py --input "<task-dir>\transcript-original.txt" --output-dir "<task-dir>\chunks" --prefix original-chunk --max-chars 9000
```

Then revise every `chunks/original-chunk-*.txt` with `prompts/revise-transcript.md`, write matching `chunks/revised-chunk-*.txt`, and combine them into `transcript-revised.txt`.

Then summarize from `transcript-revised.txt` with `prompts/summarize-lecture.md`, write `chunks/summary-chunk-*.txt`, and combine them into `lecture-summary.txt`.

Audit the combined `lecture-summary.txt` against `transcript-revised.txt` using `prompts/audit-summary-completeness.md`. Merge all recovered details into their appropriate positions and repeat the audit until no substantial omissions remain. Give special attention to side knowledge, stories, personal experiences, and meaningful teacher digressions; these are valuable class content and must not be discarded merely because they are outside the main topic.

After auditing the detailed summary, use `prompts/class-outline.md` to create
`classes/<SUBJECT>/<YYYY-MM-DD>/class-outline.md` from the material in this class.
Keep one file per course and date. If another recording belongs to the same
class, merge the new material into that outline in teaching order. Preserve
student-supplied text in the outline.

Finally update:

- `readme-<SUBJECT>.md` with course logistics only.
- `hint-<SUBJECT>.md` with exam hints only.
- `processing-notes.txt` with tools, blockers, assumptions, and quality checks.
- `exam-and-events-2-2569.md` with confirmed exam, coursework, and schedule facts from the new lecture. For an archived term, update its exam and events file.
- The site index and project memory for the applicable term using the verification commands below.

## Rules that must stay identical

- Keep the output folder format: `classes/<SUBJECT>/<YYYY-MM-DD>/video-XX/`.
- Never overwrite an existing processed video folder. If the same URL is processed again, create `video-XX-v2`, `video-XX-v3`, and so on.
- Always split `transcript-original.txt` before transcript revision.
- `transcript-revised.txt` is corrected transcript, not summary.
- `lecture-summary.txt` is Thai lecture-note prose, not a short abstract.
- Keep summaries as natural Thai prose. Do not run Thai tokenizers, local word segmentation, or artificial spacing to inflate word counts.
- Keep highlight markers such as `⚠️` for exam, score, quiz, deadline, required action, and teacher emphasis.
- Do not copy ordinary lecture content into `readme-<SUBJECT>.md`; keep it for logistics.
- Do not copy general lecture content into `hint-<SUBJECT>.md`; keep it for exam hints and preparation.

## Before final response

Run:

```powershell
python scripts/check_environment.py
python scripts/build_site_index.py --semester 2-2569
python scripts/project_memory.py --semester 2-2569 build
git status --short
```

Use `--semester 1-2569` for a lecture from the archived term.

Then check that the processed task folder contains:

- `source.txt`
- `transcript-raw.txt`
- `transcript-original.txt`
- `transcript-revised.txt`
- `lecture-summary.txt`
- `processing-notes.txt`
- `chunks/`

Check that the class-date folder contains a nonempty `class-outline.md`, and that
the applicable site index lists it as `outlinePath` on the lecture entry. After
publication, open the class and verify that **สรุปแบบหัวข้อ** shows the outline.
