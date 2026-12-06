(() => {
  "use strict";
  const lookup = (id) => document.getElementById(id);
  const finder = lookup("find-records");
  if (!finder) return;
  const search = lookup("record-search");
  const format = lookup("record-format");
  const reset = lookup("record-reset");
  const result = lookup("record-result");
  const empty = lookup("record-empty");
  const sections = [lookup("case-records"), lookup("related")];
  const normalize = (s) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const entries = sections.map((section) => Array.from(section.querySelectorAll("[data-record-kind]"), (row) => ({
    row,
    key: normalize([
      section.querySelector("h2").textContent,
      ...Array.from(row.querySelectorAll("h3, .kicker, .issuer, time"), (el) => el.textContent),
      ...Array.from(row.querySelectorAll("time[datetime]"), (el) => el.dateTime)
    ].join(" "))
  })));
  function apply() {
    const query = normalize(search.value);
    const ecfNumbers = Array.from(query.matchAll(/\becf (\d+)\b/g), (match) => String(Number(match[1])));
    const terms = query.replace(/\becf \d+\b/g, "").split(" ").filter(Boolean);
    let count = 0;
    entries.forEach((rows, index) => {
      let sectionCount = 0;
      for (const { row, key } of rows) {
        const visible = (format.value === "all" || row.dataset.recordKind === format.value) &&
          ecfNumbers.every((n) => new RegExp(`\\becf ${n}\\b`).test(key)) &&
          terms.every((term) => /^\d+$/.test(term) ? key.split(" ").includes(term) : key.includes(term));
        row.hidden = !visible;
        if (visible) sectionCount++;
      }
      // Leave section anchors available for deep links, hiding only the heading
      // and introductory copy if the active filter empties a section.
      const section = sections[index];
      section.classList.toggle("empty-record-section", sectionCount === 0);
      for (const intro of section.querySelectorAll(":scope > .kicker, :scope > h2, :scope > p")) intro.hidden = sectionCount === 0;
      count += sectionCount;
    });
    result.textContent = count === 1 ? "1 record shown" : `${count} records shown`;
    empty.hidden = count !== 0;
  }
  function clear() {
    search.value = "";
    format.value = "all";
    apply();
  }
  search.addEventListener("input", apply);
  format.addEventListener("change", apply);
  reset.addEventListener("click", () => { clear(); search.focus(); });
  window.addEventListener("hashchange", () => {
    const anchor = lookup(location.hash.slice(1));
    if (anchor?.matches("[data-record-kind]") && anchor.hidden) {
      clear();
      anchor.scrollIntoView();
    }
  });
  clear();
  finder.hidden = false;
  const shortcut = lookup("find-shortcut");
  if (shortcut) shortcut.hidden = false;
})();
