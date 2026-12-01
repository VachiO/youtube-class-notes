const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "course.js"), "utf8");
const elements = new Map();
const requests = [];
let url;
const context = vm.createContext({
  URLSearchParams,
  window: {
    location: { search: "?subject=POL2200&semester=2-2569&view=outline" },
    history: { replaceState(_state, _title, value) { url = value; } },
  },
  document: { querySelector(selector) {
    if (!elements.has(selector)) elements.set(selector, {
      classList: { add() {}, remove() {} },
      querySelectorAll() { return []; },
      removeAttribute() {},
    });
    return elements.get(selector);
  } },
  async fetch(file) {
    requests.push(file);
    return { ok: true, text: async () => "- รัฐ\n  - Sovereignty <อำนาจอธิปไตย>\n- สนธิสัญญา" };
  },
});

(async () => {
  vm.runInContext(source.replace("init();", ""), context);
  context.lecture = {
    id: "POL2200-2026-11-23-video-01", subject: "POL2200",
    dateLabelTh: "23 พฤศจิกายน 2569", video: "video-01", paragraphCount: 1,
    outlinePath: "classes/POL2200/2026-11-23/class-outline.md",
    summaryPath: "classes/POL2200/2026-11-23/video-01/lecture-summary.txt",
  };
  context.olderLecture = { ...context.lecture, id: "older", outlinePath: undefined };
  await vm.runInContext("state.lectures = [lecture, olderLecture]; openLecture(lecture, false, initialView)", context);

  assert.deepEqual(requests, ["classes/POL2200/2026-11-23/class-outline.md"]);
  assert.ok(url.endsWith("&view=outline"));
  assert.equal(elements.get("#lectureList").innerHTML.match(/data-open-outline=/g)?.length, 1);
  const content = elements.get("#summaryContent");
  assert.match(content.innerHTML, /<li>รัฐ<ul><li>Sovereignty &lt;อำนาจอธิปไตย&gt;<\/li><\/ul><\/li><li>สนธิสัญญา<\/li>/);
  vm.runInContext('state.summaryQuery = "sovereignty"; renderSummary()', context);
  assert.match(content.innerHTML, /<mark>Sovereignty<\/mark>/);
  assert.equal(elements.get("#copySummary").disabled, false);
  assert.equal(vm.runInContext("state.rawText", context), "- รัฐ\n  - Sovereignty <อำนาจอธิปไตย>\n- สนธิสัญญา");
  await vm.runInContext('openLecture(olderLecture, false, "outline")', context);
  assert.ok(!url.includes("&view=outline"));
  assert.equal(requests.at(-1), "classes/POL2200/2026-11-23/video-01/lecture-summary.txt");
  console.log("Class outline: link, legacy fallback, nested bullets, search, and copy source passed.");
})().catch(error => { console.error(error); process.exitCode = 1; });
