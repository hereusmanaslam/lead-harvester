#!/usr/bin/env node
// Coverage cursor CLI for the (region x niche) matrix.
//
//   node bin/next-cell.mjs                 # print the current cell (human)
//   node bin/next-cell.mjs --json          # print the current cell as JSON
//   node bin/next-cell.mjs --advance       # move to the next cell, print it
//   node bin/next-cell.mjs --mark-done [--added N] [--rejected M]
//                                          # mark current cell exhausted, advance
//   node bin/next-cell.mjs --status        # summary of coverage progress
import { load, save, currentCell, advance, markDone, matrixSize } from "../lib/coverage.mjs";

const args = process.argv.slice(2);
const has = (f) => args.includes(f);
const val = (f) => {
  const i = args.indexOf(f);
  return i >= 0 && args[i + 1] ? args[i + 1] : undefined;
};

const state = load();

if (has("--status")) {
  const cells = Object.values(state.cells);
  const done = cells.filter((c) => c.done).length;
  const added = cells.reduce((a, c) => a + (c.added || 0), 0);
  console.log(`Coverage: ${done}/${matrixSize} cells done, ${added} leads added total.`);
  const cur = currentCell(state);
  console.log(cur ? `Current cell: ${cur.region.label} / ${cur.niche.label}` : "All cells covered.");
  process.exit(0);
}

let cur;
if (has("--mark-done")) {
  const added = parseInt(val("--added") || "0", 10);
  const rejected = parseInt(val("--rejected") || "0", 10);
  cur = markDone(state, { added, rejected });
  save(state);
} else if (has("--advance")) {
  cur = advance(state);
  save(state);
} else {
  cur = currentCell(state);
  save(state); // persist any cursor skip-forward
}

if (!cur) {
  if (has("--json")) console.log(JSON.stringify({ done: true }));
  else console.log("All cells covered. Add more regions/niches or reset state/coverage.json.");
  process.exit(0);
}

if (has("--json")) {
  console.log(
    JSON.stringify({
      done: false,
      key: cur.key,
      region: { id: cur.region.id, label: cur.region.label, country: cur.region.country },
      niche: { id: cur.niche.id, label: cur.niche.label, search: cur.niche.search },
    })
  );
} else {
  console.log(`Region: ${cur.region.label}`);
  console.log(`Niche:  ${cur.niche.label}`);
  console.log(`Search hints: ${cur.niche.search.map((s) => `"${s} in ${cur.region.label}"`).join(", ")}`);
}
