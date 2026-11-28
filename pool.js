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

// The Season summary table, laid on a grid. It merges cells with rowspan and
// colspan, so every row gets the merged cell repeated in each slot it covers.
// Columns: 0 No., 1 Title, 2 Air date, 3 Reward, 4 Immunity, 5 Journey,
// 6 Tribe, 7 Eliminated player.
function summaryGrid(wikitext) {
  // Commented-out rows (a future episode not announced yet) are not real rows.
  const table = (wikitext.split(/==\s*Season summary\s*==/)[1] || "").replace(/<!--[\s\S]*?-->/g, "").split("\n|}")[0];
  const grid = [];
  table.split("\n|-").forEach((row, r) => {
    grid[r] ||= [];
    let col = 0;
    for (const line of row.split("\n").filter(l => /^[!|]/.test(l) && !/^\|[+}]/.test(l))) {
      const attrs = line.slice(1).match(/^\s*(?:(?:rowspan|colspan|align|style|scope)="?[^"\s|;]*"?;?\s*)*\|?/)[0];
      const span = k => +((attrs.match(k === "rowspan" ? /rowspan="?(\d+)/ : /colspan="?(\d+)/) || [0, 1])[1]);
      const cell = { text: line.slice(1 + attrs.length) };
      while (grid[r][col]) col++;
      for (let dr = 0; dr < span("rowspan"); dr++)
        for (let dc = 0; dc < span("colspan"); dc++) (grid[r + dr] ||= [])[col + dc] = cell;
      col += span("colspan");
    }
  });
  return grid;
}

// Individual challenge wins, keyed by the name Wikipedia uses in the summary
// ("Mike", "Jelly", "Kilby"). Tribe wins sit inside {{stribe}} templates and
// are dropped, so only individual wins count. Bracketed names are reward
// guests, not winners. A merged cell counts once.
function parseWins(wikitext) {
  const grid = summaryGrid(wikitext);
  const wins = {};
  ["rew", "imm"].forEach((kind, i) => {
    for (const cell of new Set(grid.map(row => row[3 + i]).filter(Boolean))) {
      const text = cell.text.replace(/\{\{nowrap\|([^}]*)\}\}/g, "$1").replace(/\{\{[^{}]*\}\}/g, "")
        .replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, "").replace(/\[[^\]]*\]/g, "");
      for (const n of text.split(/,|&|<br\s*\/?>|\band\b/)) {
        const k = norm(n);
        if (k) (wins[k] ||= { rew: 0, imm: 0 })[kind]++;
      }
    }
  });
  return wins;
}

// The next episode with no one eliminated yet: { no, airs }. Survivor airs
// Wednesdays at 8 PM Eastern, and airs is that moment as a real Date.
function nextEpisode(wikitext) {
  for (const row of summaryGrid(wikitext)) {
    if (!row[1] || !row[1].text.includes("[[#ep") || (row[7] && row[7].text.trim())) continue;
    const day = new Date(row[2].text.replace(/<[^>]*>|\{\{[^}]*\}\}/g, "").trim() + " 12:00 UTC");
    if (isNaN(day)) continue;
    // Eastern is UTC-4 in summer and UTC-5 in winter; ask the browser which.
    const off = +(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", timeZoneName: "shortOffset" })
      .formatToParts(day).find(p => p.type === "timeZoneName").value.match(/-?\d+/)[0]);
    return { no: row[0].text.replace(/\D/g, ""), airs: new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 20 - off)) };
  }
  return null;
}

// Net money for every player after each vote, for the chart. Point 0 is the start.
function history(players, boots) {
  return boots.map((_, i) => standings(players, boots.slice(0, i + 1)).map(p => p.net))
    .reduce((h, nets) => [...h, nets], [players.map(() => 0)]);
}

// Wins for one castaway: Wikipedia's summary may use first name, nickname, or last name.
function winsFor(name, wins) {
  const nick = (name.match(/"([^"]+)"/) || [])[1];
  const w = norm(name).split(" ");
  const keys = [nick, w.slice(0, -1).join(" "), w[0], w.at(-1), norm(name)].filter(Boolean).map(norm);
  const hit = keys.find(k => wins[k]);
  return hit ? wins[hit] : { rew: 0, imm: 0 };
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

if (typeof module !== "undefined") module.exports = { WIKI, norm, parseCast, parseWins, winsFor, nextEpisode, history, standings };
