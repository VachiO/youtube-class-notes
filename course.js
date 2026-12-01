const IMPORTANT_PATTERN = /⚠️|ข้อสอบ|สอบ|คะแนน|quiz|ควิส|ส่ง|กำหนด|deadline|อ่าน|จำ|สอบซ่อม|final|midterm/i;

const params = new URLSearchParams(window.location.search);
const newSemester = params.get("semester") === "2-2569";
const INDEX_URL = newSemester ? "data/2-2569/site-index.json" : "data/site-index.json";
const homeUrl = newSemester ? "index.html" : "1-2569.html";
const semesterParam = newSemester ? "&semester=2-2569" : "";
const subjectCode = params.get("subject");
const initialLectureId = params.get("lecture");
const initialQuiz = params.get("quiz");
const initialView = params.get("view");

const state = {
  index: null,
  subject: null,
  lectures: [],
  activeLectureId: "",
  activeView: "summary",
  readerRequest: 0,
  paragraphs: [],
  rawText: "",
  summaryQuery: "",
};

const el = {
  courseCode: document.querySelector("#courseCode"),
  courseTitle: document.querySelector("#courseTitle"),
  courseActions: document.querySelector("#courseActions"),
  courseReadme: document.querySelector("#courseReadme"),
  courseHints: document.querySelector("#courseHints"),
  examStatus: document.querySelector("#examStatus"),
  lectureList: document.querySelector("#lectureList"),
  lectureListMeta: document.querySelector("#lectureListMeta"),
  readerMeta: document.querySelector("#readerMeta"),
  readerTitle: document.querySelector("#readerTitle"),
  summarySearch: document.querySelector("#summarySearch"),
  readerVideoLink: document.querySelector("#readerVideoLink"),
  readerStatus: document.querySelector("#readerStatus"),
  summaryContent: document.querySelector("#summaryContent"),
  copySummary: document.querySelector("#copySummary"),
  readingContext: document.querySelector("#readingContext"),
  readingCourseCode: document.querySelector("#readingCourseCode"),
  readingExamStatus: document.querySelector("#readingExamStatus"),
  readingCourseTitle: document.querySelector("#readingCourseTitle"),
  readingLectureDate: document.querySelector("#readingLectureDate"),
  backToTop: document.querySelector("#backToTop"),
  themeToggle: document.querySelector("#themeToggle"),
};

init();

async function init() {
  restoreTheme();
  bindEvents();
  for (const selector of ["#courseHomeBrand", "#courseHomeLink"]) {
    const link = document.querySelector(selector);
    if (link) link.href = homeUrl;
  }

  if (!subjectCode) {
    renderFatal("ไม่พบรหัสวิชาใน URL");
    return;
  }

  try {
    const response = await fetch(INDEX_URL);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    state.index = await response.json();
    state.subject = (state.index.subjects || []).find((item) => item.code === subjectCode);
    state.lectures = (state.index.lectures || []).filter((lecture) => lecture.subject === subjectCode);

    if (!state.subject) {
      renderFatal(`ไม่พบรายวิชา ${subjectCode}`);
      return;
    }

    renderCourseHeader();
    await renderDossier();
    renderLectureList();
    if (!state.lectures.length) {
      document.querySelector("#reader").hidden = true;
      return;
    }

    if (initialQuiz === "1" && state.subject.code === "POL2129") {
      openQuiz(false);
    } else {
      const initial = state.lectures.find((lecture) => lecture.id === initialLectureId) || state.lectures[0];
      if (initial) openLecture(initial, false, initialView);
    }
  } catch (error) {
    renderFatal("โหลดรายวิชาไม่สำเร็จ");
    console.error(error);
  }
}

function bindEvents() {
  el.summarySearch.addEventListener("input", () => {
    state.summaryQuery = el.summarySearch.value.trim();
    if (!el.copySummary.disabled) renderSummary();
  });

  el.copySummary.addEventListener("click", copySummary);

  el.backToTop.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  window.addEventListener("scroll", () => {
    el.backToTop.hidden = window.scrollY < 500;
  }, { passive: true });

  const readerObserver = new IntersectionObserver(([entry]) => {
    el.readingContext.classList.toggle("is-visible", entry.isIntersecting);
  });
  readerObserver.observe(document.querySelector("#reader"));

  el.themeToggle.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    setTheme(next);
  });
}

function renderFatal(message) {
  el.courseTitle.textContent = message;
  el.courseReadme.innerHTML = `<p class="empty-state">กลับไปที่ <a href="${homeUrl}">หน้ารวม</a></p>`;
  el.courseHints.textContent = "";
  if (el.lectureList) el.lectureList.innerHTML = "";
  if (el.lectureListMeta) el.lectureListMeta.textContent = "";
}

function renderCourseHeader() {
  const latest = [...state.lectures].sort((a, b) => b.date.localeCompare(a.date))[0];
  document.title = `${state.subject.code} | RAM Class Notes`;
  el.courseCode.textContent = state.subject.code;
  el.courseTitle.textContent = state.subject.title;
  el.courseActions.innerHTML = `
    ${state.subject.noExam ? '<span class="status-badge">ไม่ต้องสอบ</span>' : newSemester ? '<span class="exam-label">ต้องสอบ</span>' : ""}
    <span class="count-pill">${state.lectures.length.toLocaleString("th-TH")} คาบ</span>
    ${latest ? `<span class="count-pill">ล่าสุด ${escapeHtml(latest.dateLabelTh)}</span>` : ""}
    ${state.subject.code === "POL2129" ? '<a class="open-button" href="#personalNotes">อ่านรวดเดียวก่อนสอบ</a><button class="open-button" id="openQuiz1" type="button">Quiz 1</button>' : ""}
    ${state.subject.code === "POL2100" ? '<a class="open-button" href="#examPreparation">คำตอบอัตนัยและสรุปช่วยจำ</a>' : ""}
  `;
  el.examStatus.hidden = !state.subject.noExam;
  el.readingExamStatus.hidden = !state.subject.noExam;
  document.querySelector("#openQuiz1")?.addEventListener("click", () => openQuiz(true));
}

async function renderDossier() {
  const [readme, hints] = await Promise.all([
    fetchText(state.subject.readmePath),
    fetchText(state.subject.hintPath),
  ]);
  el.courseReadme.innerHTML = markdownToHtml(readme || `# ${state.subject.code}\n\nยังไม่มีข้อมูลวิชา`);
  el.courseHints.innerHTML = markdownToHtml(hints || `# แนวสอบ ${state.subject.code}\n\nยังไม่มีแนวสอบที่บันทึกไว้`);
  if (state.subject.code === "POL2100") await renderExamPreparation();
  if (state.subject.code === "POL2129") {
    const notes = await fetchText("notes-POL2129-narrative.md");
    document.querySelector("#personalNotesContent").innerHTML = markdownToHtml(notes)
      || '<p class="empty-state">โหลดบันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง</p>';
    const panel = document.querySelector("#personalNotes");
    panel.hidden = false;
    if (window.location.hash === "#personalNotes") panel.scrollIntoView({ block: "start" });
  }
}

async function renderExamPreparation() {
  const questions = [
    { number: 1, title: "สหรัฐอเมริกา กับ อังกฤษ" },
    { number: 2, title: "ประเทศไทย กับ ญี่ปุ่น" },
  ];
  const documents = await Promise.all(questions.flatMap(({ number }) => [
    fetchText(`exam-answer-${number}-POL2100.md`),
    fetchText(`exam-outline-${number}-POL2100.md`),
  ]));
  const content = document.querySelector("#examPreparationContent");
  content.innerHTML = questions.map(({ number, title }, index) => `
    <article class="exam-question" id="exam-question-${number}">
      <h3>ข้อ ${number} · ${title}</h3>
      ${["คำตอบอัตนัย", "สรุปช่วยจำตามย่อหน้า"].map((label, version) => {
        const documentIndex = index * 2 + version;
        const text = documents[documentIndex];
        return `
          <details class="exam-version" ${version === 0 ? "open" : ""}>
            <summary>${label}</summary>
            ${text ? `<button class="open-button is-secondary" type="button" data-copy-exam="${documentIndex}">คัดลอก${label}</button>` : ""}
            <div class="markdown-body">${text ? markdownToHtml(text) : '<p class="empty-state">โหลดเนื้อหาไม่สำเร็จ กรุณาลองใหม่อีกครั้ง</p>'}</div>
          </details>
        `;
      }).join("")}
    </article>
  `).join("");
  content.querySelectorAll("[data-copy-exam]").forEach((button) => {
    button.addEventListener("click", async () => {
      const label = button.textContent;
      try {
        await writeClipboard(documents[Number(button.dataset.copyExam)].replace(/^#{1,2} /gm, ""));
        button.textContent = "คัดลอกแล้ว";
      } catch {
        button.textContent = "คัดลอกไม่สำเร็จ";
      }
      window.setTimeout(() => { button.textContent = label; }, 1800);
    });
  });
  const panel = document.querySelector("#examPreparation");
  panel.hidden = false;
  if (window.location.hash === "#examPreparation") panel.scrollIntoView({ block: "start" });
}

function renderLectureList() {
  el.lectureListMeta.textContent = `${state.lectures.length.toLocaleString("th-TH")} คาบ`;
  if (!state.lectures.length) {
    el.lectureList.innerHTML = '<p class="empty-state">ยังไม่มีสรุปคาบเรียน</p>';
    return;
  }

  el.lectureList.innerHTML = state.lectures
    .map((lecture) => {
      const isActive = lecture.id === state.activeLectureId;
      const isSummaryActive = isActive && state.activeView === "summary";
      const isScriptActive = isActive && state.activeView === "script";
      const isOutlineActive = isActive && state.activeView === "outline";
      const classes = isActive ? "lecture-row is-active" : "lecture-row";
      return `
        <article class="${classes}" data-lecture-id="${escapeHtml(lecture.id)}">
          <div>
            <h3>${escapeHtml(lecture.dateLabelTh)}</h3>
            <p>${escapeHtml(lecture.video)} · ${lecture.paragraphCount.toLocaleString("th-TH")} ย่อหน้า${newSemester ? "" : ` · ${lecture.wordCount.toLocaleString("th-TH")} คำ`}</p>
          </div>
          <div class="lecture-row-actions">
            <button class="open-button" type="button" data-open-lecture="${escapeHtml(lecture.id)}">
              ${isSummaryActive ? "กำลังอ่าน" : "อ่านคาบนี้"}
            </button>
            ${lecture.outlinePath ? `
              <button class="open-button${isOutlineActive ? "" : " is-secondary"}" type="button"
                data-open-outline="${escapeHtml(lecture.id)}" aria-pressed="${isOutlineActive}">
                สรุปแบบหัวข้อ
              </button>` : ""}
            <button class="open-button is-secondary" type="button" data-open-script="${escapeHtml(lecture.id)}">
              ${isScriptActive ? "กำลังดู Full Script" : "Full Script"}
            </button>
            ${lecture.sourceUrl ? `<a class="open-button is-secondary" href="${escapeHtml(lecture.sourceUrl)}" target="_blank" rel="noopener">วิดิโอ</a>` : ""}
          </div>
        </article>
      `;
    })
    .join("");

  el.lectureList.querySelectorAll("[data-open-lecture]").forEach((button) => {
    button.addEventListener("click", () => {
      const lecture = state.lectures.find((item) => item.id === button.dataset.openLecture);
      if (lecture) openLecture(lecture, true);
    });
  });

  el.lectureList.querySelectorAll("[data-open-outline]").forEach((button) => {
    button.addEventListener("click", () => {
      const lecture = state.lectures.find((item) => item.id === button.dataset.openOutline);
      if (!lecture) return;
      openLecture(lecture, true, "outline");
      el.lectureList.querySelector('[data-open-outline][aria-pressed="true"]')?.focus({ preventScroll: true });
    });
  });

  el.lectureList.querySelectorAll("[data-open-script]").forEach((button) => {
    button.addEventListener("click", () => {
      const lecture = state.lectures.find((item) => item.id === button.dataset.openScript);
      if (lecture) openLecture(lecture, true, "script");
    });
  });
}

async function openLecture(lecture, scrollToReader, requestedView = "summary") {
  const isScript = requestedView === "script";
  const isOutline = requestedView === "outline" && Boolean(lecture.outlinePath);
  const view = isScript ? "script" : isOutline ? "outline" : "summary";
  const request = ++state.readerRequest;
  const title = isScript ? "Full Script" : isOutline ? "สรุปแบบหัวข้อ" : "สรุป";
  const contentPath = isScript ? lecture.transcriptPath : isOutline ? lecture.outlinePath : lecture.summaryPath;
  state.activeLectureId = lecture.id;
  state.activeView = view;
  state.paragraphs = [];
  state.rawText = "";
  state.summaryQuery = "";
  el.summarySearch.value = "";
  el.summarySearch.placeholder = isOutline ? "ค้นหาในสรุปแบบหัวข้อ" : isScript ? "ค้นหาใน Full Script" : "ค้นหาในสรุปนี้";
  el.summarySearch.disabled = false;
  el.copySummary.disabled = true;
  el.copySummary.textContent = "คัดลอก" + title;
  el.summaryContent.classList.remove("markdown-body", "quiz-notes", "class-outline");
  if (isOutline) el.summaryContent.classList.add("markdown-body", "class-outline");
  el.readerMeta.textContent = `${lecture.subject} · ${lecture.video} · ${isScript ? "Full Script ฉบับเกลาคำ" : isOutline ? title : "สรุปคาบ"}`;
  el.readerTitle.textContent = lecture.dateLabelTh;
  el.readingCourseCode.textContent = lecture.subject;
  el.readingCourseTitle.textContent = lecture.courseTitle;
  el.readingLectureDate.textContent = `${lecture.dateLabelTh} · ${lecture.video}`;
  el.readingContext.hidden = false;
  if (lecture.sourceUrl) {
    el.readerVideoLink.href = lecture.sourceUrl;
    el.readerVideoLink.hidden = false;
  } else {
    el.readerVideoLink.removeAttribute("href");
    el.readerVideoLink.hidden = true;
  }
  el.readerStatus.textContent = "กำลังโหลด" + title + "...";
  el.summaryContent.innerHTML = "";
  renderLectureList();
  const viewParam = view === "summary" ? "" : "&view=" + view;
  const notesAnchor = !scrollToReader && ["#personalNotes", "#examPreparation"].includes(window.location.hash) ? window.location.hash : "";
  window.history.replaceState(null, "", `course.html?subject=${encodeURIComponent(lecture.subject)}${semesterParam}&lecture=${encodeURIComponent(lecture.id)}${viewParam}${notesAnchor}`);

  try {
    const response = await fetch(contentPath);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = await response.text();
    if (request !== state.readerRequest) return;
    state.rawText = text;
    if (!isOutline) state.paragraphs = parseParagraphs(text);
    el.copySummary.disabled = false;
    renderSummary();
    if (scrollToReader) document.querySelector("#reader").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    if (request !== state.readerRequest) return;
    el.readerStatus.textContent = "โหลด" + title + "ไม่สำเร็จ";
    el.summaryContent.innerHTML = `<p class="empty-state">ไม่พบไฟล์ ${escapeHtml(contentPath)}</p>`;
    console.error(error);
  }
}

async function openQuiz(scrollToReader) {
  const request = ++state.readerRequest;
  state.activeLectureId = "";
  state.activeView = "quiz";
  state.paragraphs = [];
  state.rawText = "";
  state.summaryQuery = "";
  el.summarySearch.value = "";
  el.summarySearch.placeholder = "ค้นหาในสรุปนี้";
  el.summarySearch.disabled = true;
  el.copySummary.disabled = true;
  el.copySummary.textContent = "คัดลอกสรุป";
  el.readerMeta.textContent = "POL2129 · Quiz 1";
  el.readerTitle.textContent = "สรุปเตรียมสอบ Quiz 1";
  el.readingCourseCode.textContent = "POL2129";
  el.readingCourseTitle.textContent = state.subject.title;
  el.readingLectureDate.textContent = "Quiz 1 · ครบ 3 คาบ";
  el.readingContext.hidden = false;
  el.readerVideoLink.removeAttribute("href");
  el.readerVideoLink.hidden = true;
  el.readerStatus.textContent = "กำลังโหลดสรุป Quiz 1...";
  el.summaryContent.innerHTML = "";
  el.summaryContent.classList.remove("class-outline");
  el.summaryContent.classList.add("markdown-body", "quiz-notes");
  renderLectureList();
  window.history.replaceState(null, "", "course.html?subject=POL2129&quiz=1");

  try {
    const text = await fetchText("quiz-1-POL2129.md");
    if (request !== state.readerRequest) return;
    if (!text) throw new Error("Quiz notes unavailable");
    state.rawText = text;
    el.summaryContent.innerHTML = markdownToHtml(text);
    el.readerStatus.textContent = "ครบ 3 คาบ · สรุปจาก transcript ฉบับเกลาคำ";
    el.copySummary.disabled = false;
    if (scrollToReader) document.querySelector("#reader").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    if (request !== state.readerRequest) return;
    el.readerStatus.textContent = "โหลดสรุป Quiz 1 ไม่สำเร็จ";
    el.summaryContent.innerHTML = '<p class="empty-state">ไม่พบไฟล์ quiz-1-POL2129.md</p>';
    console.error(error);
  }
}

function parseParagraphs(text) {
  return text
    .split(/\r?\n\s*\r?\n/)
    .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((text, index) => ({
      id: `summary-p-${index + 1}`,
      text,
      important: IMPORTANT_PATTERN.test(text),
    }));
}

function renderSummary() {
  if (state.activeView === "outline") {
    renderOutline();
    return;
  }
  const query = state.summaryQuery.toLowerCase();
  const unit = state.activeView === "script" ? "ช่วงข้อความ" : "ย่อหน้า";
  const matches = query
    ? state.paragraphs.reduce((total, paragraph) => total + paragraph.text.toLowerCase().split(query).length - 1, 0)
    : 0;

  el.readerStatus.textContent = query
    ? `พบ ${matches.toLocaleString("th-TH")} จุด · แสดงครบ ${state.paragraphs.length.toLocaleString("th-TH")} ${unit}`
    : `${state.paragraphs.length.toLocaleString("th-TH")} ${unit}`;

  el.summaryContent.innerHTML = state.paragraphs
    .map((paragraph) => {
      const classes = paragraph.important && state.activeView === "summary" ? "summary-block is-important" : "summary-block";
      return `<p class="${classes}" id="${paragraph.id}">${highlight(paragraph.text, state.summaryQuery)}</p>`;
    })
    .join("");
}

function renderOutline() {
  const html = [];
  const query = state.summaryQuery;
  const pattern = query ? new RegExp("(" + escapeRegExp(query) + ")", "gi") : null;
  let depth = 0;
  let matches = 0;

  for (const line of state.rawText.split(/\r?\n/)) {
    const bullet = /^( *)- (.+)$/.exec(line);
    if (!bullet) continue;
    const [, indent, label] = bullet;
    const nextDepth = Math.min(Math.floor(indent.length / 2) + 1, depth + 1);
    while (depth > nextDepth) {
      html.push("</li></ul>");
      depth--;
    }
    html.push(nextDepth > depth ? "<ul>" : "</li>");
    const parts = pattern ? label.split(pattern) : [label];
    matches += Math.floor(parts.length / 2);
    const text = parts.map((part, index) => index % 2 ? "<mark>" + escapeHtml(part) + "</mark>" : escapeHtml(part)).join("");
    html.push("<li>" + text);
    depth = nextDepth;
  }
  el.summaryContent.innerHTML = html.join("") + "</li></ul>".repeat(depth);
  el.readerStatus.textContent = query ? "พบ " + matches.toLocaleString("th-TH") + " จุด" : "สรุปแบบหัวข้อ";
}

async function copySummary() {
  if (!state.rawText && !state.paragraphs.length) return;
  const label = el.copySummary.textContent;

  try {
    await writeClipboard(state.rawText || state.paragraphs.map((paragraph) => paragraph.text).join("\n\n"));
    el.copySummary.textContent = "คัดลอกแล้ว";
  } catch {
    el.copySummary.textContent = "คัดลอกไม่สำเร็จ";
  }

  window.setTimeout(() => {
    el.copySummary.textContent = label;
  }, 1800);
}

async function writeClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.append(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  textarea.remove();
  if (!copied) throw new Error("Clipboard unavailable");
}

async function fetchText(path) {
  try {
    const response = await fetch(path);
    if (!response.ok) return "";
    return await response.text();
  } catch {
    return "";
  }
}

function markdownToHtml(markdown) {
  const lines = markdown.replace(/^\ufeff/, "").split(/\r?\n/);
  const html = [];
  let listOpen = false;
  let codeOpen = false;

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();

    if (line.startsWith("```")) {
      if (codeOpen) {
        html.push("</code></pre>");
        codeOpen = false;
      } else {
        closeList();
        html.push("<pre><code>");
        codeOpen = true;
      }
      continue;
    }

    if (codeOpen) {
      html.push(`${escapeHtml(line)}\n`);
      continue;
    }

    if (!line.trim()) {
      closeList();
      continue;
    }

    if (line.startsWith("# ")) {
      closeList();
      html.push(`<h3>${escapeHtml(line.slice(2))}</h3>`);
      continue;
    }

    if (line.startsWith("## ")) {
      closeList();
      html.push(`<h4>${escapeHtml(line.slice(3))}</h4>`);
      continue;
    }

    if (line.startsWith("- ")) {
      if (!listOpen) {
        html.push("<ul>");
        listOpen = true;
      }
      html.push(`<li>${escapeInlineMarkdown(line.slice(2))}</li>`);
      continue;
    }

    closeList();
    html.push(`<p>${escapeInlineMarkdown(line)}</p>`);
  }

  closeList();
  if (codeOpen) html.push("</code></pre>");
  return html.join("");

  function closeList() {
    if (listOpen) {
      html.push("</ul>");
      listOpen = false;
    }
  }
}

function highlight(text, query) {
  if (!query) return escapeHtml(text);
  return escapeHtml(text).replace(new RegExp(`(${escapeRegExp(query)})`, "gi"), "<mark>$1</mark>");
}

function setTheme(theme) {
  if (theme === "dark") {
    document.documentElement.dataset.theme = "dark";
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
  localStorage.setItem("preferred-theme", theme);
}

function restoreTheme() {
  const saved = localStorage.getItem("preferred-theme");
  if (saved) {
    setTheme(saved);
    return;
  }
  setTheme(window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
}

function escapeInlineMarkdown(value) {
  return escapeHtml(value)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
