# Notes for coding agents (Claude, Codex, Antigravity…)

Chronicle is a browser god sim: TypeScript + Vite, no framework. The simulation runs in a Web Worker
(`src/sim/worker.ts`); the main thread only renders and shows panels. Read `README.md` for the file map.

Rules of thumb:
- Keep the simulation deterministic from `S.seed`: use `R()` from `src/sim/rng.ts`, never `Math.random()` in `src/sim`.
- All sim state goes in `S` (`src/sim/state.ts`). People live in the typed arrays of `S.ppl`; slots are reused after
  death, so refer to people by `uid` across years and only cache slots within a single tick.
- Store an army's members and commander as person UIDs. Its campaign ID identifies one war, even if the same neighbours fight again. Keep roster queries on demand and pass compact campaign snapshots to both renderers.
- Run `npx tsx tools/wartest.ts <seed> 4000` for long-run war balance and `npx tsx tools/warperf.ts` for the 200-army stress fixture.
- Static tables (biomes, goods, jobs, buildings, techs, god actions) live in `src/shared/data.ts`.
- Text sent to the UI uses link tokens: `[[p:uid:Name]]` (person), `[[s:id:Name]]` (settlement), `[[c:id:Name]]` (people).
- Performance matters: the yearly tick must stay under ~60 ms at 150k people. Run `npm run simtest -- 2000 250` before
  and after changes to sim code and compare the ms/250y figures and the era timeline (Bronze Age should arrive
  roughly 6,000–4,000 BCE).
- `npm run build` must pass (it type-checks). Pushing to `main` deploys to GitHub Pages.
- 3D view: the simulation never knows about it. `src/render3d/` reads the main-thread mirror (`G` in `src/state.ts`);
  `G.bVer` bumps whenever building or road tiles change. Models are one unit per tile with +y up; place them with
  `frameAt()` from `height.ts` so they sit on the terrain. Add `?debug` to the URL to get `window.__chron`
  (`G`, `map`, `setSpeed`, `globe`) for headless screenshot checks.
- The Earth starts empty. Tests seed people with `classicStart(seed)` from `tools/seed.ts`. God powers live in
  `src/sim/god.ts`; terrain changes go through its `setTile()` so they are saved (`S.terraEdited`) and sent to the
  main thread (`terra` in the worker frame), which repaints the flat map and rebuilds the 3D ground.
