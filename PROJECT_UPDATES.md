# On-demand freshness and updates

## Status-only requests

Examples: "บอกผมที ว่าตอนนี้ uptodate หรือยัง ถ้ายัง เหลือวันไหน",
"is this project up to date?", "check missing lectures".

1. Rename this task to `ตรวจสถานะ YouTube | YYYY-MM-DD HH:mm ICT` using
   the actual start time in Asia/Bangkok. Do not rename an unrelated ongoing task.
2. Run `python scripts/processing_status.py check`. It performs the same complete
   live archive/title/published-summary validation as scan, without saving files,
   creating attempts, committing, pushing, or processing lectures.
3. Report checkedAt in Thai time, allowed video count, remaining video count,
   and each missing class date grouped by subject. Include YouTube URLs when
   useful. Zero remaining after a complete check means live archive coverage is
   up to date; it does not certify transcript quality or historical removed videos.
4. On failure report that current freshness could not be confirmed, with the
   exact blocker. A previous snapshot is historical, never a fresh zero backlog.

## Catch-up requests

Examples: "make this project up to date", "update this project",
"อัปเดตโปรเจกต์ให้ครบ".

1. Rename the coordinating task to `อัปเดต YouTube | YYYY-MM-DD HH:mm ICT`.
2. Read PROCESSING_AUTOMATION.md and PROCESS.md. Reconcile the public journal
   safely, run the environment check and complete live scan. Resolve any previous
   running attempts and verify already-published work before selecting videos.
3. If nothing is missing, report the fresh check and stop. Do not start attempts.
4. A catch-up request authorizes creating separate top-level processing tasks for
   genuinely missing videos. Keep the current chat as coordinator; it processes
   no lecture. Use create_thread, never subagents, with one exact live-validated
   URL, subject and class date per task. Launch only with the model and reasoning effort required by the project policy in AGENTS.md. If those settings are unavailable, do not start the video.
5. Run workers sequentially. Each worker follows the locking, durable start,
   retry, revision, audit, scoped publication and finish procedure in
   PROCESSING_AUTOMATION.md, but may not create another worker or process a second
   video. Name it `Process SUBJECT CLASS-DATE | YYYY-MM-DD HH:mm ICT`.
6. Wait for each task, check its result and re-scan/reconcile before choosing the
   next video. Do not start while a real prior worker is active. Do not repeatedly
   dispatch a permanently blocked video or exceed documented retries. Continue
   independent eligible work; report blocked dates and required action.
7. Finish with a fresh complete live check and report newly published lectures,
   any remaining course dates, blockers and publication delays. Never claim all
   current until the live published summaries cover the complete live archive.

Scheduled runs still process at most one video and never create worker tasks.
These commands do not change summary completeness or one-video-per-chat rules.
