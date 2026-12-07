// Rubik's Cube solver: Kociemba's two-phase algorithm with an iterative
// deepening search over the total solution length, run on the cube and on
// its inverse; the shorter result wins. The same search also runs in three
// whole-cube rotation frames, which put the two-phase subgroup on each of
// the cube's three axes in turn, and the best solution over all frames
// wins. All search limits are node counts, never the clock, so two runs
// on the same input write the same bytes.
//
// A set holds 10 instances (i001..i010); each input dir has cube.txt with a
// 54-letter facelet string (faces U, R, F, D, L, B, nine facelets each), and
// the answer is written to <output>/<id>/solution.txt as space-separated
// moves in the half-turn metric (U, U2, U').
//
// Local run on the practice set:
//   mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// ---------------------------------------------------------------------------
// Cubie model. Corners: 0 URF, 1 UFL, 2 ULB, 3 UBR, 4 DFR, 5 DLF, 6 DBL,
// 7 DRB. Edges: 0 UR, 1 UF, 2 UL, 3 UB, 4 DR, 5 DF, 6 DL, 7 DB, 8 FR,
// 9 FL, 10 BL, 11 BR. A move number is face * 3 + power, faces in the order
// U R F D L B, power 0 a clockwise quarter turn, 1 a half turn, 2 a
// counter-clockwise quarter turn.
// ---------------------------------------------------------------------------

const FACES = 'URFDLB';

// The six clockwise quarter turns as cubie permutations / orientation deltas.
const BASIC: { cp: number[]; co: number[]; ep: number[]; eo: number[] }[] = [
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // U
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // R
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] }, // F
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // D
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // L
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] }, // B
];

interface Cubie { cp: number[]; co: number[]; ep: number[]; eo: number[] }

function identityCubie(): Cubie {
  return { cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
}

/** The cube a then b: result[i] takes its cubie from a[b.perm[i]]. */
function multiply(a: Cubie, b: Cubie): Cubie {
  const cp = new Array<number>(8), co = new Array<number>(8);
  const ep = new Array<number>(12), eo = new Array<number>(12);
  for (let i = 0; i < 8; i++) { const j = b.cp[i]; cp[i] = a.cp[j]; co[i] = (a.co[j] + b.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { const j = b.ep[i]; ep[i] = a.ep[j]; eo[i] = (a.eo[j] + b.eo[i]) % 2; }
  return { cp, co, ep, eo };
}

// The 18 moves as cubie cubes, built by repeating the quarter turns.
const MOVE_CUBIE: Cubie[] = [];
for (let face = 0; face < 6; face++) {
  let cur = identityCubie();
  for (let power = 0; power < 3; power++) {
    cur = multiply(cur, BASIC[face]);
    MOVE_CUBIE.push(cur);
  }
}

function applyMove(c: Cubie, m: number): Cubie { return multiply(c, MOVE_CUBIE[m]); }

function invertMove(m: number): number { return ((m / 3) | 0) * 3 + [2, 1, 0][m % 3]; }

function invertCube(c: Cubie): Cubie {
  const out = identityCubie();
  for (let i = 0; i < 8; i++) { out.cp[c.cp[i]] = i; out.co[c.cp[i]] = (3 - c.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { out.ep[c.ep[i]] = i; out.eo[c.ep[i]] = c.eo[i]; }
  return out;
}

// Facelet layout: facelet index = 9 * face + (n - 1) in the net where each
// face is read row by row seen from outside, U on top, F at U's bottom edge.
const CORNER_FACELET = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
const EDGE_FACELET = [
  [5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25],
  [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

/** The cubie cube a 54-letter facelet string names. */
function fromFacelets(s: string): Cubie {
  const c = identityCubie();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
    const first = s[CORNER_FACELET[i][ori]];
    const name = first + s[CORNER_FACELET[i][(ori + 1) % 3]] + s[CORNER_FACELET[i][(ori + 2) % 3]];
    c.cp[i] = CORNER_COLOR.indexOf(name);
    c.co[i] = ori;
  }
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]], b = s[EDGE_FACELET[i][1]];
    const straight = EDGE_COLOR.indexOf(a + b);
    if (straight >= 0) { c.ep[i] = straight; c.eo[i] = 0; }
    else { c.ep[i] = EDGE_COLOR.indexOf(b + a); c.eo[i] = 1; }
  }
  return c;
}

// ---------------------------------------------------------------------------
// Coordinates. Phase 1 tracks corner twist (3^7), edge flip (2^11) and the
// slice combination (which four edge positions hold the slice edges FR, FL,
// BL, BR). Phase 2 tracks corner permutation (8!), the permutation of the
// eight U/D edges (8!) and the slice permutation (4!).
// ---------------------------------------------------------------------------

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
const BINOM: number[][] = [];
for (let n = 0; n <= 12; n++) {
  BINOM.push([]);
  for (let k = 0; k <= 12; k++) {
    BINOM[n].push(k > n ? 0 : k === 0 || k === n ? 1 : BINOM[n - 1][k - 1] + BINOM[n - 1][k]);
  }
}

function getTwist(co: number[]): number {
  let v = 0;
  for (let i = 0; i < 7; i++) v = v * 3 + co[i];
  return v;
}
function setTwist(co: number[], v: number): void {
  let sum = 0;
  for (let i = 6; i >= 0; i--) { co[i] = v % 3; sum += co[i]; v = (v / 3) | 0; }
  co[7] = (3 - (sum % 3)) % 3;
}
function getFlip(eo: number[]): number {
  let v = 0;
  for (let i = 0; i < 11; i++) v = v * 2 + eo[i];
  return v;
}
function setFlip(eo: number[], v: number): void {
  let sum = 0;
  for (let i = 10; i >= 0; i--) { eo[i] = v % 2; sum += eo[i]; v = (v / 2) | 0; }
  eo[11] = sum % 2;
}

/** Colex rank of the set of positions holding slice edges (values 8..11). */
function getSlice(ep: number[]): number {
  let v = 0, k = 0;
  for (let i = 0; i < 12; i++) if (ep[i] >= 8) { k++; v += BINOM[i][k]; }
  return v;
}
function setSlice(ep: number[], v: number): void {
  const pos: number[] = [];
  let rest = v;
  for (let k = 4; k >= 1; k--) {
    let p = k - 1;
    while (BINOM[p + 1][k] <= rest) p++;
    pos.push(p);
    rest -= BINOM[p][k];
  }
  pos.reverse();
  let s = 8, o = 0;
  for (let i = 0; i < 12; i++) ep[i] = pos.includes(i) ? s++ : o++;
}

/** Factorial rank of a permutation of 0..n-1 held in the first n entries. */
function permRank(p: number[], n: number): number {
  let v = 0;
  for (let i = 0; i < n; i++) {
    let smaller = 0;
    for (let j = i + 1; j < n; j++) if (p[j] < p[i]) smaller++;
    v += smaller * FACT[n - 1 - i];
  }
  return v;
}
function permUnrank(p: number[], n: number, v: number): void {
  const free = Array.from({ length: n }, (_, i) => i);
  let rest = v;
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i];
    const pick = (rest / f) | 0;
    rest -= pick * f;
    p[i] = free.splice(pick, 1)[0];
  }
}
function getCP(cp: number[]): number { return permRank(cp, 8); }
function setCP(cp: number[], v: number): void { permUnrank(cp, 8, v); }
function getEP8(ep: number[]): number { return permRank(ep, 8); }
function setEP8(ep: number[], v: number): void {
  permUnrank(ep, 8, v);
  ep[8] = 8; ep[9] = 9; ep[10] = 10; ep[11] = 11;
}
function getSP(ep: number[]): number {
  const q = [ep[8] - 8, ep[9] - 8, ep[10] - 8, ep[11] - 8, 0, 0, 0, 0];
  return permRank(q, 4);
}
function setSP(ep: number[], v: number): void {
  for (let i = 0; i < 8; i++) ep[i] = i;
  const q = new Array<number>(8).fill(0);
  permUnrank(q, 4, v);
  for (let i = 0; i < 4; i++) ep[8 + i] = q[i] + 8;
}

const GOAL_SLICE = getSlice([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);

// ---------------------------------------------------------------------------
// Move tables for every coordinate, built by applying each move to a cube
// that carries only that coordinate, and pruning tables by breadth-first
// search from the solved state. All of this is generated at startup from the
// cubie model above; nothing is read from disk.
// ---------------------------------------------------------------------------

const N_TWIST = 2187, N_FLIP = 2048, N_SLICE = 495, N_PERM = 40320, N_SP = 24;

// Moves allowed in phase 2: U and D turns of any power, half turns elsewhere.
const P2_MOVES = [0, 1, 2, 9, 10, 11, 4, 7, 13, 16];

const twistMove = new Int32Array(N_TWIST * 18);
const flipMove = new Int32Array(N_FLIP * 18);
const sliceMove = new Int32Array(N_SLICE * 18);
const cpMove2 = new Int32Array(N_PERM * 10);
const epMove2 = new Int32Array(N_PERM * 10);
const spMove2 = new Int32Array(N_SP * 10);

function buildMoveTables(): void {
  const rep = identityCubie();
  for (let v = 0; v < N_TWIST; v++) {
    setTwist(rep.co, v);
    for (let m = 0; m < 18; m++) twistMove[v * 18 + m] = getTwist(applyMove(rep, m).co);
  }
  for (let v = 0; v < N_FLIP; v++) {
    setFlip(rep.eo, v);
    for (let m = 0; m < 18; m++) flipMove[v * 18 + m] = getFlip(applyMove(rep, m).eo);
  }
  for (let v = 0; v < N_SLICE; v++) {
    setSlice(rep.ep, v);
    for (let m = 0; m < 18; m++) sliceMove[v * 18 + m] = getSlice(applyMove(rep, m).ep);
  }
  for (let v = 0; v < N_PERM; v++) {
    setCP(rep.cp, v);
    for (let j = 0; j < 10; j++) cpMove2[v * 10 + j] = getCP(applyMove(rep, P2_MOVES[j]).cp);
  }
  for (let v = 0; v < N_PERM; v++) {
    setEP8(rep.ep, v);
    for (let j = 0; j < 10; j++) epMove2[v * 10 + j] = getEP8(applyMove(rep, P2_MOVES[j]).ep);
  }
  for (let v = 0; v < N_SP; v++) {
    setSP(rep.ep, v);
    for (let j = 0; j < 10; j++) spMove2[v * 10 + j] = getSP(applyMove(rep, P2_MOVES[j]).ep);
  }
}

/** Breadth-first distances over a pair of coordinates driven by move tables. */
function pruneTable(sizeA: number, sizeB: number, moveA: Int32Array, moveB: Int32Array, startA: number, startB: number, nMoves: number): Uint8Array {
  const table = new Uint8Array(sizeA * sizeB).fill(255);
  const queue = new Int32Array(sizeA * sizeB);
  let head = 0, tail = 0;
  const start = startA * sizeB + startB;
  table[start] = 0;
  queue[tail++] = start;
  while (head < tail) {
    const cur = queue[head++];
    const a = (cur / sizeB) | 0, b = cur % sizeB;
    const d = table[cur] + 1;
    for (let m = 0; m < nMoves; m++) {
      const nxt = moveA[a * nMoves + m] * sizeB + moveB[b * nMoves + m];
      if (table[nxt] === 255) { table[nxt] = d; queue[tail++] = nxt; }
    }
  }
  return table;
}

let pruneST = new Uint8Array(0); // (slice, twist), phase 1
let pruneSF = new Uint8Array(0); // (slice, flip), phase 1
let pruneTF = new Uint8Array(0); // (twist, flip), phase 1
let pruneCP = new Uint8Array(0); // (corner perm, slice perm, parity), phase 2
let pruneEP = new Uint8Array(0); // (edge perm, slice perm, parity), phase 2

/**
 * Phase-2 distances over (permutation, slice permutation, parity). The
 * parity bit is the permutation parity shared by corners and edges: a
 * quarter turn is an odd permutation and flips it, a half turn does not.
 * Coupling the two permutations through parity makes the bound much
 * stronger than either pair table alone.
 */
function pruneTableParity(permMove: Int32Array): Uint8Array {
  const size = N_PERM * N_SP * 2;
  const table = new Uint8Array(size).fill(255);
  const queue = new Int32Array(size);
  let head = 0, tail = 0;
  table[0] = 0;
  queue[tail++] = 0;
  while (head < tail) {
    const cur = queue[head++];
    const par = cur % 2;
    const sp = ((cur / 2) | 0) % N_SP;
    const perm = (cur / (2 * N_SP)) | 0;
    const d = table[cur] + 1;
    for (let j = 0; j < 10; j++) {
      const np = permMove[perm * 10 + j];
      const ns = spMove2[sp * 10 + j];
      const npar = P2_MOVES[j] % 3 === 1 ? par : 1 - par;
      const nxt = (np * N_SP + ns) * 2 + npar;
      if (table[nxt] === 255) { table[nxt] = d; queue[tail++] = nxt; }
    }
  }
  return table;
}

function buildPruneTables(): void {
  pruneST = pruneTable(N_SLICE, N_TWIST, sliceMove, twistMove, GOAL_SLICE, 0, 18);
  pruneSF = pruneTable(N_SLICE, N_FLIP, sliceMove, flipMove, GOAL_SLICE, 0, 18);
  pruneTF = pruneTable(N_TWIST, N_FLIP, twistMove, flipMove, 0, 0, 18);
  pruneCP = pruneTableParity(cpMove2);
  pruneEP = pruneTableParity(epMove2);
}

/** Permutation parity of a corner permutation (equals the edge parity). */
function permParity(cp: number[]): number {
  let inv = 0;
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) if (cp[j] < cp[i]) inv++;
  return inv % 2;
}

// ---------------------------------------------------------------------------
// Search. Phase 1: IDA* over (twist, flip, slice) to the subgroup G1 (all
// orientations solved, slice edges home). Whenever a phase-1 path reaches
// G1, the cubie state is rebuilt by replaying the path and phase 2 (IDA*
// over the permutation coordinates, G1 moves only) tries to finish within
// the remaining length. The driver first takes any solution, then retries
// with a shrinking total-length cap. Work is bounded by a node counter.
// ---------------------------------------------------------------------------

class BudgetOut { }
class Solved { }

interface Search {
  nodes: number;
  budget: number; // hard ceiling for the whole solveCube call
  limit: number;  // current sub-limit (phase A runs under a smaller one)
  best: number[] | null;
}

const AXIS = [0, 1, 2, 0, 1, 2]; // face -> axis (U/D, R/L, F/B)

/** True when move on `face` may follow a move on `lastFace` in a canonical path. */
function faceOk(face: number, lastFace: number): boolean {
  if (lastFace < 0) return true;
  if (face === lastFace) return false;
  if (AXIS[face] === AXIS[lastFace] && face < lastFace) return false;
  return true;
}

function dfs2(s: Search, cp: number, ep: number, sp: number, par: number, depth: number, limit: number, lastFace: number, path: number[]): boolean {
  if (++s.nodes > s.limit) throw new BudgetOut();
  const h = Math.max(pruneCP[(cp * N_SP + sp) * 2 + par], pruneEP[(ep * N_SP + sp) * 2 + par]);
  if (h === 0) return true;
  if (depth + h > limit) return false;
  for (let j = 0; j < 10; j++) {
    const m = P2_MOVES[j];
    const face = (m / 3) | 0;
    if (!faceOk(face, lastFace)) continue;
    path.push(m);
    if (dfs2(s, cpMove2[cp * 10 + j], epMove2[ep * 10 + j], spMove2[sp * 10 + j], m % 3 === 1 ? par : 1 - par, depth + 1, limit, face, path)) return true;
    path.pop();
  }
  return false;
}

/** Phase 2 with iterative deepening from its lower bound up to `cap`. */
function solvePhase2(s: Search, cp: number, ep: number, sp: number, par: number, cap: number, lastFace: number): number[] | null {
  const lb = Math.max(pruneCP[(cp * N_SP + sp) * 2 + par], pruneEP[(ep * N_SP + sp) * 2 + par]);
  const path: number[] = [];
  for (let lim = lb; lim <= cap; lim++) {
    path.length = 0;
    if (dfs2(s, cp, ep, sp, par, 0, lim, lastFace, path)) return path.slice();
  }
  return null;
}

interface Phase1Job {
  s: Search;
  cube: Cubie;       // the cube being solved (for the phase-2 replay)
  cap: number;       // total length still allowed for phase 1 + phase 2
  p1cap: number;     // phase-1 depth limit (deepened gradually)
  firstOnly: boolean; // stop at the first complete solution (phase A)
  dynamic: boolean;  // cap tracks best-1 live (phase B improvement sweep)
  rev: boolean;      // iterate moves in reverse order (sweep diversity)
}

function dfs1(job: Phase1Job, twist: number, flip: number, slice: number, depth: number, lastFace: number, path: number[]): void {
  const s = job.s;
  if (++s.nodes > s.limit) throw new BudgetOut();
  const cap = job.dynamic && s.best !== null ? s.best.length - 1 : job.cap;
  const h = Math.max(pruneST[slice * N_TWIST + twist], pruneSF[slice * N_FLIP + flip], pruneTF[twist * N_FLIP + flip]);
  if (depth + h > cap || depth + h > job.p1cap) return;
  if (h === 0 && depth === job.p1cap) {
    // Frontier G1 state: rebuild the cubie state and try to finish in
    // phase 2. Splits whose phase-1 part ends in a phase-2 move are
    // skipped — the state one move earlier was already in G1, so the same
    // total length is reachable from that earlier split.
    if (path.length > 0) {
      const lm = path[path.length - 1];
      const lf = (lm / 3) | 0;
      if (lf === 0 || lf === 3 || lm % 3 === 1) return;
    }
    let state = job.cube;
    for (const m of path) state = applyMove(state, m);
    const cp = getCP(state.cp), ep = getEP8(state.ep), sp = getSP(state.ep);
    const rest = solvePhase2(s, cp, ep, sp, permParity(state.cp), cap - depth, lastFace);
    if (rest !== null && (s.best === null || path.length + rest.length < s.best.length)) {
      s.best = path.concat(rest);
      if (job.firstOnly) throw new Solved();
    }
    return;
  }
  for (let k = 0; k < 18; k++) {
    const m = job.rev ? 17 - k : k;
    const face = (m / 3) | 0;
    if (!faceOk(face, lastFace)) continue;
    path.push(m);
    dfs1(job, twistMove[twist * 18 + m], flipMove[flip * 18 + m], sliceMove[slice * 18 + m], depth + 1, face, path);
    path.pop();
  }
}

/**
 * Solve one cubie cube with at most `budget` search nodes. Returns the move
 * list, or null when the budget ran out before any solution was found.
 */
function solveCube(cube: Cubie, budget: number): number[] | null {
  const s: Search = { nodes: 0, budget, limit: Math.min(budget, PHASE_A_NODES), best: null };
  const twist = getTwist(cube.co), flip = getFlip(cube.eo), slice = getSlice(cube.ep);
  const path: number[] = [];
  const lb1 = Math.max(pruneST[slice * N_TWIST + twist], pruneSF[slice * N_FLIP + flip], pruneTF[twist * N_FLIP + flip]);
  // Phase A: any solution, first at the baseline's own cap of 22, then 25.
  // The phase-1 depth limit deepens from its lower bound so the first G1
  // state met is a shallow one, whose phase 2 is short.
  const phaseA = (): void => {
    for (const capA of [22, 25]) {
      for (let p1 = lb1; p1 <= Math.min(capA, 16) && s.best === null; p1++) {
        path.length = 0; // a Solved/BudgetOut unwind leaves the scratch path dirty
        try {
          dfs1({ s, cube, cap: capA, p1cap: p1, firstOnly: true, dynamic: false, rev: false }, twist, flip, slice, 0, -1, path);
        } catch (e) {
          if (!(e instanceof Solved)) throw e;
        }
      }
      if (s.best !== null) break;
    }
  };
  try {
    phaseA();
  } catch (e) {
    if (!(e instanceof BudgetOut)) throw e;
  }
  if (s.best === null) {
    // Phase A starved under its sub-limit: give it the whole budget.
    s.limit = budget;
    try {
      phaseA();
    } catch (e) {
      if (!(e instanceof BudgetOut)) throw e;
    }
    if (s.best === null) return null;
  }
  // Phase B: one deepening sweep over the phase-1 depth with a live cap of
  // best-1: every G1 state met tries to beat the incumbent, and each
  // improvement tightens the cap for everything searched afterwards.
  s.limit = budget;
  try {
    for (let p1 = lb1; p1 <= 15; p1++) {
      path.length = 0;
      dfs1({ s, cube, cap: 0, p1cap: p1, firstOnly: false, dynamic: true, rev: false }, twist, flip, slice, 0, -1, path);
    }
  } catch (e) {
    if (!(e instanceof BudgetOut)) throw e;
  }
  return s.best;
}

/** Solve a cube directly and through its inverse; keep the shorter answer. */
function solveBest(cube: Cubie, budgetEach: number): number[] {
  const direct = solveCube(cube, budgetEach);
  const inv = solveCube(invertCube(cube), budgetEach);
  let invMoves: number[] | null = null;
  if (inv !== null) {
    invMoves = inv.slice().reverse().map(invertMove);
  }
  if (direct === null) return invMoves ?? [];
  if (invMoves === null) return direct;
  return invMoves.length < direct.length ? invMoves : direct;
}

// ---------------------------------------------------------------------------
// Whole-cube rotation frames. Conjugating the cube by a rotation R moves
// the two-phase subgroup onto another physical axis: solve R*c*R^-1 with
// the standard solver, then rename each solution move's face by the same
// rotation (turn power unchanged) to get a solution of c. The rotation
// cubies are derived from the facelet tables: the rotation carries the
// face f of every cubie position to the face PHI[f].
// ---------------------------------------------------------------------------

const FACE_OF = (idx: number): string => FACES[(idx / 9) | 0];

function rotationCubie(phi: Record<string, string>): Cubie {
  const R = identityCubie();
  for (let i = 0; i < 8; i++) {
    const srcFaces = CORNER_FACELET[i].map(FACE_OF);
    const img = srcFaces.map(f => phi[f]);
    let j = 0;
    for (let t = 0; t < 8; t++) {
      const tf = CORNER_FACELET[t].map(FACE_OF);
      if (img.every(f => tf.includes(f))) { j = t; break; }
    }
    R.cp[j] = i;
    R.co[j] = CORNER_FACELET[j].findIndex(idx => FACE_OF(idx) === phi[srcFaces[0]]);
  }
  for (let i = 0; i < 12; i++) {
    const srcFaces = EDGE_FACELET[i].map(FACE_OF);
    const img = srcFaces.map(f => phi[f]);
    let j = 0;
    for (let t = 0; t < 12; t++) {
      const tf = EDGE_FACELET[t].map(FACE_OF);
      if (img.every(f => tf.includes(f))) { j = t; break; }
    }
    R.ep[j] = i;
    R.eo[j] = FACE_OF(EDGE_FACELET[j][0]) === phi[srcFaces[0]] ? 0 : 1;
  }
  return R;
}

interface Frame { R: Cubie; Rinv: Cubie; faceMap: number[] }

function makeFrame(phi: Record<string, string>): Frame {
  const R = rotationCubie(phi);
  const faceMap = [0, 1, 2, 3, 4, 5].map(i => FACES.indexOf(phi[FACES[i]]));
  return { R, Rinv: invertCube(R), faceMap };
}

// The identity frame and one quarter turn about each horizontal axis:
// together the three frames put the subgroup on the U/D, F/B and R/L axes.
const FRAMES: Frame[] = [
  makeFrame({ U: 'U', R: 'R', F: 'F', D: 'D', L: 'L', B: 'B' }),
  makeFrame({ U: 'F', F: 'D', D: 'B', B: 'U', R: 'R', L: 'L' }),
  makeFrame({ U: 'R', R: 'D', D: 'L', L: 'U', F: 'F', B: 'B' }),
];

/** Solve a cube in every rotation frame; keep the shortest answer. */
function solveAll(cube: Cubie, budgetEach: number): number[] {
  let best: number[] | null = null;
  for (const fr of FRAMES) {
    const rc = multiply(fr.R, multiply(cube, fr.Rinv));
    const sol = solveBest(rc, budgetEach);
    const back = sol.map(m => fr.faceMap[(m / 3) | 0] * 3 + (m % 3));
    if (best === null || back.length < best.length) best = back;
  }
  return best ?? [];
}

const MOVE_NAME = (m: number): string => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

// Per-pass search budget in nodes (fixed counts, never the clock, so runs
// are deterministic). A pass is one solveCube call; each cube gets six of
// them (three rotation frames, direct and inverse). Phase A may use at
// most PHASE_A_NODES of a pass before the improvement sweep gets the rest.
const NODE_BUDGET = 3500000;
const PHASE_A_NODES = 1200000;

function main(): void {
  buildMoveTables();
  buildPruneTables();
  const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
  const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  for (const id of readdirSync(I).sort()) {
    const cube = fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
    const moves = solveAll(cube, NODE_BUDGET);
    mkdirSync(join(O, id), { recursive: true });
    writeFileSync(join(O, id, 'solution.txt'), moves.map(MOVE_NAME).join(' ') + '\n');
  }
}

main();
