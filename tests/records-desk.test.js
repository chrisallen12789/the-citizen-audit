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
