// Coverage cursor over the (region x niche) matrix. Persists progress in
// state/coverage.json so daily runs advance without re-covering finished cells.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { regions } from "../config/regions.js";
import { niches } from "../config/niches.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const STATE_PATH = resolve(ROOT, "state", "coverage.json");

export function cellKey(regionId, nicheId) {
  return `${regionId}||${nicheId}`;
}

export function load() {
  try {
    const s = JSON.parse(readFileSync(STATE_PATH, "utf8"));
    s.cursor ??= { region: 0, niche: 0 };
    s.cells ??= {};
    return s;
  } catch {
    return { cursor: { region: 0, niche: 0 }, cells: {}, updatedAt: null };
  }
}

export function save(state) {
  state.updatedAt = new Date().toISOString();
  writeFileSync(STATE_PATH, JSON.stringify(state, null, 2) + "\n");
}

function isDone(state, r, n) {
  return state.cells[cellKey(regions[r].id, niches[n].id)]?.done === true;
}

// Find the first not-done cell at or after (r,n), scanning row-major.
// Returns { region, niche } indices, or null when everything is done.
function findOpen(state, r, n) {
  for (let ri = r; ri < regions.length; ri++) {
    for (let ni = ri === r ? n : 0; ni < niches.length; ni++) {
      if (!isDone(state, ri, ni)) return { region: ri, niche: ni };
    }
  }
  return null;
}

// The cell to work right now: the cursor position, skipped forward past any
// already-done cells. Returns { region, niche, key, cell } or null.
export function currentCell(state) {
  const open = findOpen(state, state.cursor.region, state.cursor.niche);
  if (!open) return null;
  state.cursor = open;
  const region = regions[open.region];
  const niche = niches[open.niche];
  return { regionIndex: open.region, nicheIndex: open.niche, region, niche, key: cellKey(region.id, niche.id) };
}

// Move the cursor to the next not-done cell after the current position.
export function advance(state) {
  let { region: r, niche: n } = state.cursor;
  n += 1;
  if (n >= niches.length) {
    n = 0;
    r += 1;
  }
  const open = findOpen(state, r, n);
  if (!open) {
    state.cursor = { region: regions.length, niche: 0 }; // exhausted
    return null;
  }
  state.cursor = open;
  return currentCell(state);
}

// Merge run stats into the current cell (without marking it done).
export function recordRun(state, { added = 0, rejected = 0 }) {
  const cur = currentCell(state);
  if (!cur) return;
  const c = (state.cells[cur.key] ??= { added: 0, rejected: 0, done: false });
  c.added += added;
  c.rejected += rejected;
  c.lastRun = new Date().toISOString();
}

// Mark the current cell done (exhausted) and advance the cursor.
export function markDone(state, { added = 0, rejected = 0 } = {}) {
  const cur = currentCell(state);
  if (!cur) return null;
  const c = (state.cells[cur.key] ??= { added: 0, rejected: 0, done: false });
  c.added += added;
  c.rejected += rejected;
  c.done = true;
  c.doneAt = new Date().toISOString();
  return advance(state);
}

export const matrixSize = regions.length * niches.length;
