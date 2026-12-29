const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const root = path.join(__dirname, "..", "public");
const get = (name) => fs.readFileSync(path.join(root, name), "utf8");

test("homepage, records desk, case file, source index and corrections can be reached", () => {
  assert.match(get("index.html"), /href="\/records\/"[^>]*>Open the Records Desk/);
  assert.match(get("records/index.html"), /href="\/records\/al-anbagi\/"/);
  const html = get("records/al-anbagi/index.html");
  assert.match(html, /href="\/challenge.html"/);
  assert.ok(html.indexOf('id="case-records"') < html.indexOf('id="reporting"'));
  assert.ok(html.indexOf('id="related"') < html.indexOf('id="reporting"'));
  for (const route of ["/records/", "/records/al-anbagi/"]) {
    assert.ok(get("sitemap.xml").includes(`<loc>https://thecitizenaudit.org${route}</loc>`));
  }
});

test("download records retain canonical sources and exact local bytes", () => {
  const { records } = JSON.parse(get("records/catalog.json"));
  const csv = get("records/catalog.csv");
  const html = get("records/al-anbagi/index.html");
  assert.equal(new Set(records.map((r) => r.id)).size, records.length);
  assert.equal(records.filter((r) => r.availability === "file").length, 3);
  for (const r of records) {
    assert.equal(new URL(r.source).protocol, "https:");
    assert.match(r.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(csv.includes(r.id) && html.includes(`id="${r.id.toLowerCase()}"`));
    if (!r.file) {
      assert.equal(r.availability, "source link");
      assert.equal(r.sha256, "");
      continue;
    }
    assert.match(r.file, /^\/records\/[a-z0-9/-]+\.pdf$/);
    assert.ok(html.includes(`href="${r.file}" download`));
    const b = fs.readFileSync(path.join(root, r.file));
    assert.equal(b.subarray(0, 5).toString("utf8"), "%PDF-");
    assert.equal(b.length, r.bytes);
    assert.equal(createHash("sha256").update(b).digest("hex"), r.sha256);
    assert.ok(csv.includes(r.sha256));
  }
});

test("active deployment contains only the records library, with an exact legacy rollback", () => {
  const repo = path.join(__dirname, "..");
  const dir = path.join(repo, "records-site");
  const config = fs.readFileSync(path.join(repo, "wrangler.toml"), "utf8");
  assert.match(config, /directory = "\.\/records-site"/);
  assert.match(config, /not_found_handling = "404-page"/);
  const read = (p) => fs.readFileSync(path.join(dir, p), "utf8");
  assert.match(read("index.html"), /<h1>Read the record\.<\/h1>/);
  assert.match(read("index.html"), /href="\/records\/al-anbagi\/"/);
  assert.equal(read("index.html"), read("records/index.html"));
  assert.match(read("corrections/index.html"), /mailto:corrections@thecitizenaudit.org/);
  assert.match(read("404.html"), /content="noindex"/);
  for (const legacy of ["audits.html", "charter.html", "audit/index.html", "downloads/the-citizen-audit-v1.0.pdf", "data", "articles", "support.html"]) {
    assert.ok(!fs.existsSync(path.join(dir, legacy)), legacy);
  }
  const caseHtml = read("records/al-anbagi/index.html");
  assert.ok(caseHtml.indexOf('id="case-records"') < caseHtml.indexOf('id="reporting"'));
  assert.doesNotMatch(caseHtml, /href="\/(?:audits|constitution|challenge)\.html"/);
  const { records } = JSON.parse(read("records/catalog.json"));
  const csv = read("records/catalog.csv");
  const files = records.filter((r) => r.file);
  assert.equal(files.length, 4);
  for (const r of files) {
    assert.ok(caseHtml.includes(`href="${r.file}" download`));
    const blob = fs.readFileSync(path.join(dir, r.file.slice(1)));
    assert.equal(createHash("sha256").update(blob).digest("hex"), r.sha256);
    assert.equal(blob.length, r.bytes);
    assert.ok(csv.includes(r.sha256));
    const old = path.join(root, r.file.slice(1));
    if (fs.existsSync(old)) assert.deepEqual(blob, fs.readFileSync(old));
  }
  assert.deepEqual([...read("sitemap.xml").matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]), [
    "https://thecitizenaudit.org/", "https://thecitizenaudit.org/records/al-anbagi/", "https://thecitizenaudit.org/corrections/", "https://thecitizenaudit.org/resources/"
  ]);
});

test("case finder labels published rows and leaves all records visible without JavaScript", () => {
  const dir = path.join(__dirname, "..", "records-site");
  const html = fs.readFileSync(path.join(dir, "records/al-anbagi/index.html"), "utf8");
  const home = fs.readFileSync(path.join(dir, "index.html"), "utf8");
  assert.match(html, /id="find-records"[^>]+ hidden>/);
  assert.match(html, /<input id="record-search" type="search"/);
  assert.match(html, /id="record-result" role="status"/);
  assert.match(html, /<script src="\/records\/find\.js" defer>/);
  assert.match(home, /href="\/records\/al-anbagi\/#ca-aa-009"/);
  const indexedRows = [...html.matchAll(/<article class="record" id="([^"]+)" data-record-kind="([^"]+)">/g)]
    .map((match) => [match[1], match[2]]);
  const { records } = JSON.parse(fs.readFileSync(path.join(dir, "records/catalog.json"), "utf8"));
  const expected = records.map((r) => [r.id.toLowerCase(), r.file ? "pdf" : "link"]);
  expected.push(["county-exhibit", "link"]);
  assert.deepEqual(indexedRows.sort(), expected.sort());
});

test("case finder requires an exact ECF number and combines filters", () => {
  const live = path.join(__dirname, "..", "records-site");
  const make = (extra = {}) => ({
    value: "", hidden: false, textContent: "", listeners: {},
    classList: { toggle() {} }, addEventListener(name, handler) { this.listeners[name] = handler; },
    querySelectorAll() { return []; }, focus() {}, ...extra
  });
  const row = (label, kind, day) => make({ dataset: { recordKind: kind },
    querySelectorAll(selector) { return selector === "time[datetime]" ? [{ dateTime: day }] : [{ textContent: label }]; } });
  const order = row("ECF 7 Bond-hearing order", "pdf", "2026-11-25");
  const other = row("ECF 57 Dismissal opinion", "pdf", "2022-01-26");
  const link = row("Docket index", "link", "2026-12-05");
  const section = (heading, rows) => make({ querySelector: () => ({ textContent: heading }),
    querySelectorAll: (selector) => selector === "[data-record-kind]" ? rows : [] });
  const ids = { "find-records":make(), "record-search":make(), "record-format":make(),
    "record-reset":make(), "record-result":make(), "record-empty":make(),
    "case-records":section("Al-Anbagi case records", [order, link]),
    related:section("Separate case: Ramos-Gomez", [other]) };
  require("node:vm").runInNewContext(fs.readFileSync(path.join(live, "records/find.js"), "utf8"), {
    document: { getElementById: (id) => ids[id] }, window: { addEventListener() {} }
  });
  const search = ids["record-search"];
  const format = ids["record-format"];
  const result = ids["record-result"];
  search.value = "ECF 7"; search.listeners.input();
  assert.equal(result.textContent, "1 record shown");
  assert.equal(order.hidden, false);
  assert.equal(other.hidden, true);
  search.value = "ECF 57"; search.listeners.input();
  assert.equal(result.textContent, "1 record shown");
  assert.equal(order.hidden, true);
  assert.equal(other.hidden, false);
  format.value = "link"; format.listeners.change();
  assert.equal(result.textContent, "0 records shown");
  assert.equal(ids["record-empty"].hidden, false);
  ids["record-reset"].listeners.click();
  assert.equal(result.textContent, "3 records shown");
});

test("records pages use the new independent brand and retain labeled document access", () => {
  const dir = path.join(__dirname, "..", "records-site");
  const read = (f) => fs.readFileSync(path.join(dir, f), "utf8");
  for (const f of ["index.html", "records/index.html", "records/al-anbagi/index.html", "corrections/index.html"]) {
    assert.match(read(f), /src="\/brand\/record-window.svg"[^>]*alt=""/);
    assert.match(read(f), /id="main" tabindex="-1"/);
  }
  assert.equal(read("favicon.svg"), read("brand/record-window.svg"));
  assert.match(read("records/desk.css"), /@import url\("\/brand\/tokens.css"\)/);
  assert.match(read("records/al-anbagi/index.html"), /id="find-shortcut" hidden/);
  assert.equal((read("records/al-anbagi/index.html").match(/class="record-type">PDF</g) || []).length, 4);
  assert.equal((read("records/al-anbagi/index.html").match(/class="record-type">External source</g) || []).length, 3);
});

test("Record Window and action icons keep human-readable accessible labels", () => {
  const dir = path.join(__dirname, "..", "records-site");
  const read = (f) => fs.readFileSync(path.join(dir, f), "utf8");
  const mark = read("brand/record-window.svg");
  assert.match(mark, /M28 32h20v10H28z/);
  assert.equal(mark, read("favicon.svg"));
  const pages = ["index.html", "records/index.html", "records/al-anbagi/index.html", "corrections/index.html"];
  for (const p of pages) {
    const html = read(p);
    assert.match(html, /class="brand-mark" src="\/brand\/record-window.svg"[^>]*alt=""/);
    for (const entry of html.matchAll(/<a\b[^>]*><svg class="ui-icon"[^>]*>.*?<\/svg>(.*?)<\/a>/gs)) {
      assert.match(entry[0], /aria-hidden="true" focusable="false"/);
      assert.match(entry[1], /^<span>[^<]+<\/span>$/);
    }
  }
  assert.match(read("records/al-anbagi/index.html"), /<span>Download PDF<\/span>/);
  assert.match(read("records/al-anbagi/index.html"), /<span>Open source<\/span>/);
});

test("Field File editions download directly and the publishing relationship is clear", () => {
  const dir = path.join(__dirname, "..", "records-site");
  const read = (name) => fs.readFileSync(path.join(dir, name));
  for (const name of ["index.html", "records/index.html", "resources/index.html", "records/al-anbagi/index.html", "corrections/index.html"]) {
    assert.match(read(name).toString(), /run by <a href="https:\/\/readthelastlantern\.substack\.com\/">The Last Lantern<\/a>/i);
  }
  assert.match(read("index.html").toString(), /href="\/resources\/">Get the Field File/);
  const page = read("resources/index.html").toString();
  for (const [edition, hash] of Object.entries({
    print: "d01bec76094ed03f997b82373b6ba0e1bb40ccee18981814d4461e9fa913b7df",
    fillable: "d012cc9a7a515c064ab6aa7404c954be4af53cc95ae5bde4ed6a807fb06da3cd"
  })) {
    const file = `resources/citizen-audit-field-file-${edition}.pdf`;
    assert.ok(page.includes(`href="/${file}" download`));
    assert.equal(createHash("sha256").update(read(file)).digest("hex"), hash);
  }
});

test("Al-Anbagi chronology links each entry and report to an existing source", () => {
  const dir = path.join(__dirname, "..", "records-site");
  const html = fs.readFileSync(path.join(dir, "records/al-anbagi/index.html"), "utf8");
  const [timeline] = html.match(/<ol class="dossier-entries">[\s\S]*?<\/ol>/);
  const [reports] = html.match(/<ol class="report-entries">[\s\S]*?<\/ol>/);
  const dates = [...timeline.matchAll(/<time datetime="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(dates, [...dates].sort().reverse());
  assert.deepEqual(dates, ["2026-12-14", "2026-12-13", "2026-12-08", "2026-12-08", "2026-12-07", "2026-12-01", "2026-11-25", "2026-11-12", "2026-10-11", "2026-09-15", "2026-09-13", "2026-09-02"]);
  assert.equal((reports.match(/readthelastlantern\.substack\.com\/p\//g) || []).length, 4);
  assert.match(timeline, /Western District · Docket entry \(ECF 11\)[\s\S]*?Government files status report with bond order attached[\s\S]*?href="#ca-aa-docket"/);
  for (const section of [timeline, reports]) {
    for (const row of section.matchAll(/<li(?: [^>]+)?>[\s\S]*?<\/li>/g)) {
      assert.match(row[0], /href="(?:#(?:ca-aa-|county-exhibit|report-dec17)|\/records\/al-anbagi\/files\/[^"#]+\.pdf#page=[1-3]")/);
      for (const link of row[0].matchAll(/href="#([^"]+)"/g)) {
        assert.ok(html.includes(`id="${link[1]}"`), link[1]);
      }
    }
  }
  const cover = "/records/al-anbagi/files/2026-12-01-ecf-09-cover.png";
  assert.ok(html.includes(`src="${cover}"`));
  assert.ok(fs.readFileSync(path.join(dir, cover.slice(1))).subarray(1, 4).equals(Buffer.from("PNG")));
});

test("pinpoint citations open the published PDF at the correct page", () => {
  const dir = path.join(__dirname, "..", "records-site");
  const html = fs.readFileSync(path.join(dir, "records/al-anbagi/index.html"), "utf8");
  const hrefs = [...html.matchAll(/href="(\/records\/al-anbagi\/files\/[^"#]+\.pdf)#page=(\d+)"/g)];
  const pairs = new Set(hrefs.map(([, href, page]) => `${path.basename(href)}:${page}`));
  assert.deepEqual([...pairs].sort(), [
    "2026-11-25-ecf-07-order.pdf:1", "2026-12-01-ecf-09-opinion.pdf:1",
    "2026-12-01-ecf-09-opinion.pdf:2", "2026-12-01-ecf-09-opinion.pdf:3"
  ]);
  for (const [, href] of hrefs) assert.ok(fs.existsSync(path.join(dir, href.slice(1))));
  assert.match(html, /what the judge ordered · ECF 9, p\. 3/);
  assert.match(html, /bond-hearing quotes · ECF 9, p\. 2/);
  assert.match(html, /id="not-here"[^>]*>[\s\S]*?Listed, no copy here[\s\S]*?Not independently reviewed[\s\S]*?ECF 11[\s\S]*?Exhibit A[\s\S]*?not obtained or independently reviewed either document/);
});
