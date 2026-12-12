// Rebuilds lib/seed-cards.js from the producer's approved lists, using the Cards page's own
// sheet reader so the Card IDs match an upload. Run: node cards/build_seed.mjs
//   danrawo-cards.csv  Paríẹ̀ and Kájúẹ̀
//   fakoyo-cards.csv   Fakọyọ

import fs from "fs";
const html = fs.readFileSync(new URL("../public/cards.html", import.meta.url), "utf8");
const line = (re) => html.match(re)[0];
const start = html.indexOf("function parseCsv(");
const end = html.indexOf("\n}\n", html.indexOf("async function readSheet(")) + 3;
const code = [line(/^const norm = .*$/m), line(/^const PREFIX = .*$/m), html.slice(start, end), "return readSheet;"].join("\n");
const readSheet = new Function(code)();

const rows = [];
for (const file of ["danrawo-cards.csv", "fakoyo-cards.csv"]) {
  const res = await readSheet(fs.readFileSync(new URL(file, import.meta.url), "utf8"));
  const count = (g) => res.cards.filter((c) => c.game === g).length;
  console.error(file, "p", count("p"), "k", count("k"), "f", count("f"), "problems", res.problems, "skipped", res.skipped.length);
  if (res.problems.length) process.exit(1);
  for (const c of res.cards) {
    if (rows.some((r) => r[0] === c.id)) { console.error("same question twice:", c.q1); process.exit(1); }
    rows.push([c.id, c.game, c.q1, c.a1]);
  }
}
fs.writeFileSync(new URL("../lib/seed-cards.js", import.meta.url), `// The producer's approved question lists (cards/danrawo-cards.csv and cards/fakoyo-cards.csv),
// built in so the app starts with them. For each game, these load once: only when the
// database has no cards at all for that game. After that the Cards page is how questions
// change. Rebuild with cards/build_seed.mjs.
// [Card ID, game, question, answer]
export default ${JSON.stringify(rows, null, 0).replace(/\],\[/g, "],\n[")};
`);
