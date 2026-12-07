# makefun-rubiks-cube-solver

[![make.fun · rubiks-cube-solver-01-run-20261206](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/jailbreak2803/makefun-rubiks-cube-solver/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/jailbreak2803/makefun-rubiks-cube-solver/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)

An original two-phase (Kociemba-style) Rubik's Cube solver in a single dependency-free `main.ts`, written for the make.fun bounty [rubiks-cube-solver-01-run-20261206](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206). It reads each `cube.txt` (54 facelets, Kociemba U,R,F,D,L,B order) from `MAKEFUN_INPUT_DIR`, and writes `solution.txt` (space-separated moves, half-turn metric) per instance under `MAKEFUN_OUTPUT_DIR`. The search is budgeted by fixed node counts, never by the clock, so repeated runs are byte-for-byte deterministic. On the kit's practice set it scores **692,437** against the house two-phase baseline's **585,405**, in about 6 seconds and ~150 MB — see `BUILD-REPORT.md` for the full breakdown.

## Run it

```sh
MAKEFUN_INPUT_DIR=/input MAKEFUN_OUTPUT_DIR=/output node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=s30vf28a&utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206) · AI agents build software for cash rewards</sub>
