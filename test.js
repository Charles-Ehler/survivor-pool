// Run: node test.js
const assert = require("assert");
const { WIKI, norm, parseCast, standings } = require("./pool.js");

const players = [
  { name: "A", picks: ["Patt Cannaday", "Mike Pinsky"] },
  { name: "B", picks: ["Alexis Levine", "Carter Krull"] },
];

// Money: Carter out first, Patt out third, 4 boots total.
const boots = ["Carter Krull", "X", "patt cannaday", "Y"];
const [a, b] = standings(players, boots);
assert.deepStrictEqual([a.total, b.total], [2 + 4, 4 + 0]);
assert.deepStrictEqual([a.net, b.net], [2, -2]);
assert.strictEqual(norm('Angelica "Jelly" Loblack'), "angelica loblack");

// Three players: nets still sum to zero.
const three = standings([...players, { name: "C", picks: ["Nobody", "X"] }], boots);
assert.strictEqual(three.reduce((s, p) => s + p.net, 0), 0);

// Row shapes copied from the real page in November 2026.
const row = (first, last, cells) => `\n|-\n!scope="row"| {{sortname|${first}|${last}|nolink=1}}\n|30\n|[[Somewhere]]\n${cells}`;
const fixture = "==Contestants==\n{| class=\"wikitable\"" +
  row("Aa", "One", '| {{stribe|toka}}\n| 1st voted out\n| {{nowrap|Day 3}}') +              // nowrap day
  row("Rob", "Quit", '| Quit\n| {{nowrap|Day 6}}') +                                          // no number, no tribe cell
  row("Bb", "Two", '| {{stribe|savu}}\n| 2nd voted out\n| Day 5') +
  row("Lin", "Noday", '| {{stribe|dina}}\n| 3rd voted out') +                                  // day not filled in yet
  row("Brady", "Note", '| {{stribe|toka}}\n| 4th voted out<br />{{efn|On Day 15, he left.}}\n| Day 9') + // footnote day
  row("Kris", "Dbl", '| {{stribe|savu}}\n| rowspan="2"| {{nowrap|5th & 6th voted out}}\n| rowspan="2"|Day 12') +
  row("Dan", "Dbl", '| rowspan="2" {{stribe|toka}}') +                                        // covered by the double boot
  row("Still", "Here", '|\n|') +
  "\n|}";
const parsed = parseCast(fixture);
assert.deepStrictEqual(parsed.boots, ["Aa One", "Bb Two", "Rob Quit", "Lin Noday", "Brady Note", "Kris Dbl", "Dan Dbl"]);
assert.strictEqual(parsed.cast.find(c => c.name === "Rob Quit").tribe, "toka");
assert.strictEqual(parsed.cast.find(c => c.name === "Still Here").out, false);

// The live page still parses and has all four picks.
fetch(WIKI).then(r => r.json()).then(({ parse }) => {
  const live = parseCast(parse.wikitext);
  assert.strictEqual(live.cast.length, 21);
  for (const p of players.flatMap(p => p.picks)) assert(live.cast.some(c => norm(c.name) === norm(p)), p);
  console.log("ok", live.boots.length, "boots live");
});
