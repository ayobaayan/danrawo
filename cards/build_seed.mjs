// Rebuilds lib/seed-cards.js from the producer's approved lists, using the Cards page's own
// sheet reader so the Card IDs match an upload. Run: node cards/build_seed.mjs
//   danrawo-cards.csv  Paríẹ̀ and Kájúẹ̀ (a Note starting "English: …" marks a question that was
//                      reworded from English; the old one is swapped out once on the live site)
//   fakoyo-cards.csv   Fakọyọ

import fs from "fs";
const html = fs.readFileSync(new URL("../public/cards.html", import.meta.url), "utf8");
const line = (re) => html.match(re)[0];
const start = html.indexOf("function parseCsv(");
const end = html.indexOf("\n}\n", html.indexOf("async function readSheet(")) + 3;
const code = [line(/^const norm = .*$/m), line(/^const PREFIX = .*$/m), html.slice(start, end), "return { readSheet, parseCsv, hashId };"].join("\n");
const { readSheet, parseCsv, hashId } = new Function(code)();

const PREFIX_ = { p: "P-", k: "K-" };
const rows = [];
const swaps = []; // [old English Card ID, its Yoruba Card ID], from "English: …" in the Note column
for (const file of ["danrawo-cards.csv", "fakoyo-cards.csv"]) {
  const text = fs.readFileSync(new URL(file, import.meta.url), "utf8");
  const res = await readSheet(text);
  const count = (g) => res.cards.filter((c) => c.game === g).length;
  console.error(file, "p", count("p"), "k", count("k"), "f", count("f"), "problems", res.problems, "skipped", res.skipped.length);
  if (res.problems.length) process.exit(1);
  for (const c of res.cards) {
    if (rows.some((r) => r[0] === c.id)) { console.error("same question twice:", c.q1); process.exit(1); }
    rows.push([c.id, c.game, c.q1, c.a1]);
  }
  if (file === "danrawo-cards.csv") {
    const [head, ...body] = parseCsv(text);
    const col = (name) => head.findIndex((h) => h.trim().toLowerCase().startsWith(name));
    const [gi, qi, ni] = [col("game"), col("question"), col("note")];
    for (const r of body) {
      const m = /^English:\s*(.+?)\s*(\||$)/.exec(r[ni] || "");
      if (!m) continue;
      const g = { p: "p", k: "k" }[r[gi].normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase()[0]];
      swaps.push([await hashId(PREFIX_[g], m[1]), await hashId(PREFIX_[g], r[qi])]);
    }
    console.error("English → Yoruba swaps", swaps.length);
  }
}
// Fakọyọ drafts that were not approved: taken out of use once, if they were ever uploaded.
const approved = new Set(rows.map((r) => r[0]));
const draft = await readSheet(fs.readFileSync(new URL("fakoyo-draft.csv", import.meta.url), "utf8"));
const dropped = draft.cards.map((c) => c.id).filter((id) => !approved.has(id));
console.error("unapproved Fakọyọ drafts", dropped.length);
fs.writeFileSync(new URL("../lib/seed-cards.js", import.meta.url), `// The producer's approved question lists (cards/danrawo-cards.csv and cards/fakoyo-cards.csv),
// built in so the app starts with them. For each game, these load once: only when the
// database has no cards at all for that game. After that the Cards page is how questions
// change. Rebuild with cards/build_seed.mjs.
// [Card ID, game, question, answer]
export default ${JSON.stringify(rows, null, 0).replace(/\],\[/g, "],\n[")};

// Questions that were in English and are now in Yoruba: [old English Card ID, Yoruba Card ID].
// Used once on a live database to swap the old ones out (see swapToYoruba in lib/cards.js).
export const SWAPS = ${JSON.stringify(swaps).replace(/\],\[/g, "],\n[")};

// Fakọyọ draft questions that were not approved.
export const DROPPED = ${JSON.stringify(dropped)};
`);
