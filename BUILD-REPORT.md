# Build report — Rubik's Cube solver entry

Contest: `rubiks-cube-solver-01-run-20261206` (make.fun, $150 pool, deadline 2026-12-08T00:00:00Z).
Entry: a single `main.ts` at the repository root, no dependencies, run directly as `node main.ts`
(Node native type-stripping; only erasable TypeScript syntax is used).

## Approach

An original implementation of the Kociemba two-phase algorithm, written from scratch for this
entry (cubie model, coordinate move tables and pruning tables all derived in code at startup;
nothing copied from the kit's baseline or starter beyond the trivial env-var I/O pattern):

- **Cubie model** with the standard quarter-turn tables for U/R/F/D/L/B; coordinates: twist
  (3^7), flip (2^11), slice (colex rank, 495), corner/edge permutation ranks (40320), slice
  permutation (24).
- **Pruning tables** built by BFS at startup (~1.6 s, counted in the run): phase 1 uses the max
  of three pair tables — (slice, twist), (slice, flip), (twist, flip); phase 2 uses two
  parity-coupled tables — (corner perm, slice perm, parity) and (edge perm, slice perm, parity),
  each 1,935,360 entries. The parity bit couples the corner and edge permutations and makes the
  phase-2 bound much stronger than plain pair tables. All tables were spot-checked for
  admissibility on random walks (0 violations in 400+ samples per table family).
- **Search per cube** (IDA* in both phases; canonical move ordering that skips same-face and
  out-of-order same-axis continuations; phase-1 solutions whose last move is itself a phase-2
  move are skipped, as that split is reachable one move earlier):
  - *Phase A* finds a first solution: phase-1 depth deepens from its lower bound, total cap 22
    (then 25), under a sub-budget of 1,200,000 nodes so the improvement phase always keeps most
    of the budget.
  - *Phase B* improves it: a deepening sweep over the phase-1 depth with a live cap of
    `best − 1`; every G1 state met tries to beat the incumbent and each improvement tightens the
    cap for everything searched afterwards.
  - The cube is solved **directly and through its inverse** (independent 4,000,000-node budget
    each) and the shorter solution wins.
- **Determinism**: all budgets are fixed node counts; the program never reads the wall clock,
  so repeated runs on the same input are byte-for-byte identical (verified: two full runs,
  `diff -r` clean).

## Practice-set results (kit scorer, this machine, Node v24.22.1)

| instance | par | this solver | score | house baseline | score |
|----------|-----|-------------|-------|----------------|-------|
| i001 | 16 | 19 moves | 767,313 | 22 moves | 623,140 |
| i002 | 14 | 20 moves | 592,000 | 22 moves | 523,967 |
| i003 | 15 | 20 moves | 650,000 | 22 moves | 571,901 |
| i004 | 14 | 20 moves | 592,000 | 22 moves | 523,967 |
| i005 | 16 | 19 moves | 767,313 | 20 moves | 712,000 |
| i006 | 14 | 20 moves | 592,000 | 22 moves | 523,967 |
| i007 | 16 | 20 moves | 712,000 | 22 moves | 623,140 |
| i008 | 15 | 19 moves | 698,615 | 22 moves | 571,901 |
| i009 | 15 | 20 moves | 650,000 | 22 moves | 571,901 |
| i010 | 15 | 16 moves | 903,125 | 21 moves | 608,163 |
| **total** | | **avg 19.3 moves** | **692,437** | **avg 21.6 moves** | **585,405** |

Margin over the baseline: **+107,032 (+18.3%)**, with all 10 instances solved and validated by
the kit's own scorer (`passed: 1, answered: 10` for both entries).

## Runtime and memory (whole 10-cube run, including table generation)

- This solver: **6.2 s wall**, peak RSS **149.5 MiB** (limits: 60 s, 512 MB).
- House baseline, same machine: 2.0 s wall (it stops at its first solution per cube).

## Exact commands used

```sh
KIT=~/workspace/makefun/rubik-kit-dl/rubiks-cube-solver-01-run-20261206-kit

# this solver on the practice set
MAKEFUN_INPUT_DIR=$KIT/practice/input MAKEFUN_OUTPUT_DIR=/tmp/rubik/out5 node main.ts

# house baseline on the practice set
MAKEFUN_INPUT_DIR=$KIT/practice/input MAKEFUN_OUTPUT_DIR=/tmp/rubik/outbl node $KIT/baselines/two-phase/main.ts

# scoring (same invocation for both output dirs)
MAKEFUN_OUTPUT_DIR=<out> MAKEFUN_REFERENCE_DIR=$KIT/practice/reference \
  MAKEFUN_SCORES_DIR=<scores> node $KIT/program/scorer/score.ts
```

## Files

- `main.ts` — the solver (21,300 bytes; SHA-256 in the submission notes).
- `README.md`, `LICENSE` (MIT, © giabach2803), `BUILD-REPORT.md` — total repository size is
  far below the 1 MiB cap.
