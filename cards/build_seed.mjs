// Rebuilds lib/seed-cards.js from cards/danrawo-cards.csv, using the Cards page's own
// sheet reader so the Card IDs match an upload. Run: node cards/build_seed.mjs

import fs from "fs";
const html = fs.readFileSync(new URL("../public/cards.html", import.meta.url), "utf8");
const norm = html.match(/^const norm = .*$/m)[0];
const start = html.indexOf("function parseCsv(");
const end = html.indexOf("\n}\n", html.indexOf("async function readSheet(")) + 3;
const code = norm + "\n" + html.slice(start, end) + "\nreturn readSheet;";
const readSheet = new Function(code)();
const res = await readSheet(fs.readFileSync(new URL("danrawo-cards.csv", import.meta.url), "utf8"));
console.error("cards", res.cards.length, "p", res.cards.filter(c=>c.game==="p").length, "k", res.cards.filter(c=>c.game==="k").length, "problems", res.problems, "skipped", res.skipped.length);
const rows = res.cards.map(c => [c.id, c.game, c.q1, c.a1]);
fs.writeFileSync(new URL("../lib/seed-cards.js", import.meta.url), `// The producer's reviewed question list (cards/danrawo-cards.csv), built in so a new
// database starts with it. Loaded once, only when the cards table is empty; after that
// the Cards page is how questions change. Rebuild with cards/build_seed.mjs.
// [Card ID, game, question, answer]
export default ${JSON.stringify(rows, null, 0).replace(/\],\[/g, "],\n[")};
`);
