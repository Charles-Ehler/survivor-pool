// Pool logic. No page code here, so test.js can run it in node.

const WIKI = "https://en.wikipedia.org/w/api.php?action=parse&page=Survivor_51&prop=wikitext&format=json&formatversion=2&origin=*";

// "Angelica "Jelly" Loblack" and "angelica loblack" should match.
const norm = s => s.replace(/"[^"]*"/g, " ").replace(/\s+/g, " ").trim().toLowerCase();

const EXIT = /(\d+)(?:st|nd|rd|th) voted out|evacuated|quit|eliminated|lost fire/i;

// Reads the Contestants table. Returns every castaway, and the ones who are
// gone in the order they left. "Nth voted out" sets the order; a quit or other
// exit with no number slots in after the last vote on or before its day.
// Wikipedia merges cells with rowspan: a double boot shares one Placement and
// Day cell, and a tribe cell covers the rows under it. Those rows carry over.
function parseCast(wikitext) {
  const table = (wikitext.split(/==\s*Contestants\s*==/)[1] || "").split("\n|}")[0];
  const cast = [];
  let carry = null, lastTribe = "none";
  for (const row of table.split("\n|-")) {
    const m = row.match(/\{\{sortname\|([^|}]+)\|([^|}]+)/);
    if (!m) continue;
    // Last "Day N" in the row: footnotes can mention other days first.
    let exit = row.match(EXIT), day = +([...row.matchAll(/Day\s*(\d+)/g)].at(-1) || [0, 0])[1];
    if (exit) {
      const span = +((row.split("\n").find(l => EXIT.test(l)) || "").match(/rowspan="?(\d+)/) || [0, 1])[1];
      carry = span > 1 ? { exit, day, left: span - 1 } : null;
    } else if (carry) {
      ({ exit, day } = carry);
      if (--carry.left === 0) carry = null;
    }
    // ponytail: a row with no tribe cell takes the row above's, right for the
    // Original column, which is the one shown. Later tribe swaps are ignored.
    lastTribe = (row.match(/stribe\|(\w+)/) || [])[1] || lastTribe;
    cast.push({
      name: `${m[1]} ${m[2]}`.replace(/\s+/g, " ").trim(),
      tribe: lastTribe,
      out: !!exit,
      day: exit ? day : 0,
      // ponytail: "9th & 10th voted out" gives both the 10th, so a double boot
      // pair ties. Only matters if both are picks.
      nth: exit && exit[1] ? +exit[1] : 0,
    });
  }
  const gone = cast.filter(c => c.out);
  const key = c => c.nth || Math.max(0, ...gone.filter(o => o.nth && o.day && o.day <= c.day).map(o => o.nth)) + 0.5;
  const boots = gone.sort((a, b) => key(a) - key(b)).map(c => c.name);
  return { cast, boots };
}

// Every boot, each pick still in the game earns $1. Everyone settles with
// everyone, so your net is what you earned over each other player, added up.
function standings(players, boots) {
  const earned = pick => {
    const i = boots.findIndex(b => norm(b) === norm(pick));
    return i === -1 ? boots.length : i;
  };
  const totals = players.map(p => p.picks.reduce((s, k) => s + earned(k), 0));
  const sum = totals.reduce((a, b) => a + b, 0);
  return players.map((p, i) => ({
    name: p.name,
    total: totals[i],
    net: players.length * totals[i] - sum,
    picks: p.picks.map(k => ({ name: k, earned: earned(k), out: earned(k) < boots.length })),
  }));
}

if (typeof module !== "undefined") module.exports = { WIKI, norm, parseCast, standings };
