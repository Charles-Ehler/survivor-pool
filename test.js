// Run: node test.js
const assert = require("assert");
const { WIKI, norm, parseCast, parseWins, winsFor, nextEpisode, history, standings } = require("./pool.js");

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

// Season summary: a reward+immunity cell merged across two rows must not
// shift the next row's eliminated player into the Immunity column.
const summary = "==Season summary==\n{|\n! No. !! Title\n|-\n" +
  '! rowspan="2"| 5\n| rowspan="2"| "[[#ep1|A]]"\n| rowspan="2"| Oct\n| rowspan="2" colspan="2"; {{stribe|toka}}\n| {{stribe|savu}}\n| Alexis\n|-\n' +
  "| {{stribe|dina}}\n| Linnea\n|-\n" +
  '! 7\n| "[[#ep2|B]]"\n| Nov\n| Brady, {{nowrap|Thien An}}<br />[Guest]\n| Mike\n| none\n| Brady\n|-\n' +
  '! rowspan="2"| 10\n| rowspan="2"| "[[#ep3|C]]"\n| rowspan="2"| Nov\n| Mike\n| Mike\n| Maggie\n|-\n' +
  "| {{stribe|none}}\n| Cristian\n| Carter\n|}";
const wins = parseWins(summary);
assert.deepStrictEqual(winsFor("Mike Pinsky", wins), { rew: 1, imm: 2 });
assert.deepStrictEqual(winsFor("Thien An Nguyen", wins), { rew: 1, imm: 0 });
assert.deepStrictEqual(winsFor("Cristian Chavez", wins), { rew: 0, imm: 1 });
assert.deepStrictEqual(winsFor("Linnea Capobianco", wins), { rew: 0, imm: 0 });
assert.deepStrictEqual(winsFor("Guest Person", wins), { rew: 0, imm: 0 });

// Next episode: first row with nobody eliminated, 8 PM Eastern. December is
// UTC-5, so 01:00 UTC the next day. Commented-out rows do not count.
const upcoming = summary.replace("\n|}", '\n|-\n! 11\n| "[[#ep4|D]]"\n| December 2, 2026\n|\n|\n|\n|\n|\n|-\n<!--\n! 12\n| "[[#ep5|E]]"\n| x\n-->\n|}');
const ep = nextEpisode(upcoming);
assert.strictEqual(ep.no, "11");
assert.strictEqual(ep.airs.toISOString(), "2026-12-03T01:00:00.000Z");
assert.strictEqual(nextEpisode(summary), null);

// Chart history: one point per vote plus the start, same nets as standings.
const h = history(players, boots);
assert.strictEqual(h.length, boots.length + 1);
assert.deepStrictEqual(h[0], [0, 0]);
assert.deepStrictEqual(h.at(-1), [a.net, b.net]);

// The live page still parses and has all four picks.
fetch(WIKI).then(r => r.json()).then(({ parse }) => {
  const live = parseCast(parse.wikitext);
  assert.strictEqual(live.cast.length, 21);
  for (const p of players.flatMap(p => p.picks)) assert(live.cast.some(c => norm(c.name) === norm(p)), p);
  console.log("ok", live.boots.length, "boots live");
});
