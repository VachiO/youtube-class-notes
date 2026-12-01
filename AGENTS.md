# AGENTS.md

## Project Purpose

This project turns one YouTube class recording into Thai study files.

Before processing on any machine, follow `PROCESS.md` and run:

```text
python scripts/check_environment.py
```

If the environment check fails, fix the setup before processing.

The normal user command is:

```text
process <youtube-url> as "<subject>" from <dd.mm.yyyy>
```

Example:

```text
process https://www.youtube.com/watch?v=fzGMIZ-5XuU as "POL3179" from 01.06.2026
```

For เทอม 1/2569, the project focuses only on these subjects:

```text
POL3128
POL1101
POL2129
POL2107
POL3179
POL2100
POL2102
```

The active term is 2/2569. Its seven courses are POL2200, POL2110, POL2106,
POL2128, POL2300, POL2104 and POL2109, and the learner takes all seven exams.
Use [the 2/2569 lecture archive](https://sites.google.com/rumail.ru.ac.th/2-2569).
For a subject outside the course list for the applicable term, confirm the subject
with the user before processing. The 1/2569 list above applies to the archived term.

## One Video Per Chat/Task

- Trigger exactly one separate Codex chat for each video. Each processing chat handles one YouTube recording across its entire history.
- Launch each processing chat with model `gpt-6.2-sol` and reasoning effort `high`. If those settings are unavailable, do not start video processing.
- A status or coordination chat may discover multiple videos. Each processing chat receives only its assigned video URL, course and date. Never delegate additional videos to subagents.

## Finding and Publishing Term Information

- For freshness and catch-up, follow PROJECT_UPDATES.md.
- For exam, event, health and duplicate checks in the active term, use `python scripts/project_memory.py --semester 2-2569` with the needed subcommand. The sources of truth are `exam-and-events-2-2569.md` for course announcements and `data/2-2569/course-meta.json` for personal exam status.
- After processing an active-term lecture, run `python scripts/build_site_index.py --semester 2-2569` and `python scripts/project_memory.py --semester 2-2569 build`. Verify the corresponding files under `data/2-2569/`.

When this command is used, do the work end to end unless blocked by YouTube access, missing dependencies, or a transcript that cannot be obtained.

## User Processing Preferences

- Use `gpt-6.2-sol` with reasoning effort `high` exclusively for video processing.
- When deciding whether lecture detail is useful or excessive, preserve the extra supported detail first. Do not invent facts or treat uncertain claims as confirmed.
- After processing and verification are complete, commit and push the finished task outputs without waiting for a separate request. Keep unrelated unfinished work outside the task commit.


## Output Layout

Create outputs under:

```text
classes/<SUBJECT>/<YYYY-MM-DD>/video-XX/
```

If the same URL is processed again for the same subject and date, create a new version instead of overwriting:

```text
classes/<SUBJECT>/<YYYY-MM-DD>/video-XX-v2/
classes/<SUBJECT>/<YYYY-MM-DD>/video-XX-v3/
```

Required files for each video:

```text
source.txt
transcript-raw.txt
transcript-original.txt
transcript-revised.txt
lecture-summary.txt
processing-notes.txt
chunks/
```

Use meaningful chunk names:

```text
chunks/original-chunk-001.txt
chunks/revised-chunk-001.txt
chunks/summary-chunk-001.txt
```

## Processing Steps

1. Parse the URL, subject, and date from the user's command.
2. Check whether the subject is listed for the applicable term. If not, ask the user to confirm before continuing.
3. Convert `dd.mm.yyyy` to `yyyy-mm-dd`.
4. Run `scripts/init_task.py` to create the correct target folder and write `source.txt`.
5. Run `scripts/get_youtube_transcript.py` to fetch the transcript.
6. Save the raw transcript output to `transcript-raw.txt`.
7. Save the readable transcript, with timestamps removed, to `transcript-original.txt`.
8. Always split `transcript-original.txt` into chunks before LLM revision.
9. Revise every chunk using `prompts/revise-transcript.md`.
10. Combine revised chunks into `transcript-revised.txt`.
11. Summarize from `transcript-revised.txt`, split into chunks when needed, using `prompts/summarize-lecture.md`.
12. Combine summary chunks into `lecture-summary.txt`.
13. Audit `lecture-summary.txt` against `transcript-revised.txt` using `prompts/audit-summary-completeness.md`.
14. Merge every recovered detail into the appropriate position in `lecture-summary.txt`.
15. Repeat the audit until no substantial omissions remain. Do not accept the summary based only on reaching 2000 words.
16. Update or create `readme-<SUBJECT>.md` with course logistics only, such as class schedule, quiz dates, score rules, submission instructions, and required materials. Do not copy ordinary lecture content into this file.
17. Update or create `hint-<SUBJECT>.md` with exam hints only, such as likely exam topics, teacher statements about what will be tested, question formats, required memorization, and concrete preparation instructions.
18. Update `processing-notes.txt` with what was done, what tools worked, and any problems.
19. Run the applicable term's `scripts/build_site_index.py` command so the new processed video appears on the static page.

## Class Outline

After auditing the detailed summary, follow [the class outline prompt](prompts/class-outline.md)
and create or update the class's Thai outline at
`classes/<SUBJECT>/<YYYY-MM-DD>/class-outline.md` before rebuilding the site
index. This is required for every newly processed class. Keep one outline per
course and class date. When a class spans several recordings, merge the material
from the current recording into the date's outline in teaching order, retaining
material supported by earlier parts. Preserve any student-written outline and
merge any additions without rewriting their text. Verify the published class
shows the **สรุปแบบหัวข้อ** view and that its outline file is nonempty.

## Transcript Revision Rules

`transcript-revised.txt` is not a summary.

The goal is to correct Thai YouTube speech-to-text errors while preserving the original lecture as closely as possible.

Rules:

- Keep the same sequence as the original transcript.
- Keep the same meaning.
- Keep the amount of detail.
- Keep line breaks reasonably close to the chunk source when possible.
- Correct obvious speech-to-text mistakes using context.
- Preserve technical terms in English when they are useful for study or search, such as `LLM`, `API`, `database`, `policy`, `consent`, `ChatGPT`.
- Do not polish the lecture into an essay.
- Do not remove side comments that contain class content, university agenda, assignments, quizzes, deadlines, or useful background knowledge.
- Remove or reduce only clearly empty filler when it does not carry meaning, such as repeated "เน€เธญเนเธญ", "เธญเนเธฒ", "เนเธญเน€เธ", or repeated false starts.

## Lecture Summary Rules

`lecture-summary.txt` must be in Thai.

This is a detailed lecture-note style summary, not a short abstract.

The minimum length is 2000 words, but this is only a floor and never a completion target. The final notes should normally retain approximately 40–60% of the information-bearing text of the revised transcript and may exceed 60% for information-dense lectures. Never compress only because the output is already long.

Think of the summary as dropping only unnecessary spoken filler from the revised transcript. The user did not attend the class, so the summary must preserve enough detail to understand the lecture, class experience, important side knowledge, and all practical announcements.

Must include:

- Main lecture content.
- Examples explained by the teacher.
- Side knowledge and background comments.
- Stories, anecdotes, personal experiences, and meaningful off-topic discussion from the teacher. Treat these as valuable class content, not disposable filler, when they add context, illustrate an idea, reveal the teacher's reasoning or experience, or provide useful general knowledge.
- Class or university agenda.
- Assignments, quizzes, meetings, training, deadlines, appointments, and instructions.
- Any detail that may affect exams, homework, attendance, or understanding the course.

Graduation-oriented course context:

- Assume the course is designed so the teacher is trying to help students finish the course and pass 100%.
- Treat exam hints, exam scope, likely exam topics, reading instructions, "this will be on the exam", "read this part", "remember this", "I will ask this", quiz details, scoring rules, grading opportunities, and attendance or training requirements as critical information.
- Mark these critical items clearly in the summary with `⚠️` or another obvious marker, while keeping the summary mostly continuous prose.
- Do not shorten these critical items aggressively. Preserve the teacher's exact meaning, concrete conditions, dates, scores, required actions, and consequences.
- When the teacher explains an agenda item that affects grades, such as training, meetings, assignments, quizzes, attendance, or extra credit, state it directly and concretely. Do not soften it into vague language.
- If the teacher's wording is important, quote a short phrase from the teacher and then explain it in Thai.

Style:

- Thai prose.
- Long continuous lecture-note style.
- Do not use local Thai word segmentation, tokenization, or artificial spaces between Thai words to satisfy word-count checks. Keep the summary in natural Thai prose like normal study notes.
- Paragraphs are allowed.
- When an English technical term or proper concept is useful to keep, write the English term followed by a Thai explanation in parentheses on first use, such as `Democracy (ประชาธิปไตย)`, `Federalism (สหพันธรัฐนิยม)`, or `impeachment (กระบวนการถอดถอน)`.
- After the first use, use either the English term, the Thai term, or both, depending on which is clearest in context.
- Avoid heavy re-organization.
- Preserve the lecture order as much as possible.
- Do not use many headings or bullets unless the source lecture clearly shifts topics and doing so prevents confusion.

## Quality Checks

Before final response, check:

- `transcript-raw.txt` exists.
- `transcript-original.txt` exists and is not empty.
- `transcript-revised.txt` exists and is not a summary.
- `lecture-summary.txt` exists and is at least 2000 words unless the transcript itself is unusually short and this is documented.
- `lecture-summary.txt` has been audited against `transcript-revised.txt` with `prompts/audit-summary-completeness.md`, and all substantial omissions have been restored.
- Side knowledge, stories, personal experiences, and meaningful teacher digressions have not been removed merely because they are outside the main topic.
- No existing video folder was overwritten.
- `processing-notes.txt` records blockers and assumptions.
- `readme-<SUBJECT>.md` contains relevant course logistics from the new summary.
- `hint-<SUBJECT>.md` contains relevant exam hints from the new summary.
- `data/site-index.json` includes the newly processed video unless processing stopped before a usable summary existed.

If YouTube blocks transcript access, stop after creating the task folder and record the blocker in `processing-notes.txt`.



