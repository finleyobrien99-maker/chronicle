# Codex brief: war, armies and their aftermath

You are working on **Chronicle**, a browser history simulator on the real Earth (TypeScript + Vite, no framework).
Every person is simulated individually, settlements grow from a real economy, and peoples rise and fall over
12,000 years. Your job is to turn war from a dice roll into one of the deepest systems in the game: real armies
made of named people, campaigns that need feeding, field battles, sieges, conquest and everything war leaves
behind. Then make all of it visible on the map, the 3D globe and the panels.

Take your time and go deep. This brief is your whole budget. Finish each phase properly, with tests, before
starting the next. Thorough and correct is better than wide and shallow.

---

## 0. Before you start

1. Pull the latest `main` from `github.com/finleyobrien99-maker/chronicle`. Another agent (Claude) has just
   reworked the god powers and the start of the game. **The Earth now starts empty**: people only exist where
   the player drops them with the "Drop people" power (`godAct('spawn', tile, 0, size)` in `src/sim/god.ts`).
   - If `startWorld` still takes an `origin` argument when you pull, the rework hasn't landed yet. Work on top
     of whatever `main` has, but write your test harness so it can seed people with `godAct('spawn', ...)`.
2. Read `AGENTS.md`, `README.md` (file map) and `ROADMAP.md` (milestone table, row "A4 / B3 · War and
   aftermath"). They are short. Follow them.
3. Run `npm install`, `npm run build`, `npx tsx tools/replaytest.ts 320` and `npm run simtest -- 2000 250`.
   Write down the ms per 250 years so you can compare after every phase.

## 1. Ground rules (non-negotiable)

- **Deterministic simulation.** Never call `Math.random()` in `src/sim/`. Use `R()`, `ri()` and `pick()` from
  `src/sim/rng.ts`. Same seed means same history. `tools/replaytest.ts` must pass after every phase.
- **Performance.** The yearly tick must stay under ~60 ms at 150,000 people. Your work may add **at most
  8 ms per year** in the worst case: lots of wars, hundreds of armies. No per-tick scans over every person
  in the world. Keep per-army lists of soldier uids and work on those.
- **People are referred to by `uid`** across years. Slots in `S.ppl` are reused after death, so only cache a
  slot within a single tick (`S.ppl.slot(uid)` gives the current slot or -1).
- **All simulation state lives in `S`** (`src/sim/state.ts`) and must survive save/load (`src/sim/checkpoint.ts`
  saves a `structuredClone` of `S`). Use arrays, plain objects, typed arrays, Maps and Sets only: no class
  instances or functions in state. **Bump `const version` in `checkpoint.ts`** when the state shape changes.
- **Text to the UI** uses link tokens: `[[p:uid:Name]]` person, `[[s:id:Name]]` settlement, `[[c:id:Name]]`
  people. Use the existing helpers `pLink`, `pLinkSlot`, `sTok`, `cTok` and `cTokCap`. Plain English, British
  spelling, no jargon. A 12-year-old should understand every line.
- **Don't touch the god powers UI or the start screen.** That means `src/sim/god.ts`, the powers panel in
  `src/ui/panes.ts` (`panePowers`) and the start flow in `src/main.ts`. The "Stir up war" and "Bring peace"
  powers call `declare()` and end wars by clearing `Rel.war`. If you change how wars start or end, keep those
  two working by giving them a clean function to call: `startWar(att, def, reason)` and
  `makePeace(a, b, terms)`. Change the two `case`s in `god.ts` to use them, and do nothing else in that file.
- `npm run build` must pass (it type-checks). Commit in small, working steps with clear messages. Pushing to
  `main` deploys the site, so only push builds that work.

## 2. How war works today (read the code: `src/sim/polity.ts`)

- `diplomacy()` runs yearly over every pair in `S.rels` (`Rel` in `state.ts`). Relations drift with borders,
  trade, ruler aggression (`traitAggr`) and culture. Below -40 there's a small chance of `declare()`.
- `declare(r, a, b)` marks the war, picks the most skilled soldier as general (`F_GENERAL`, title "General")
  and logs it.
- Each war year there's a 55% chance of one `battle(r, att, def)`: the **nearest pair of towns** fight a
  single abstract clash. Strength comes from the polity's soldier count, adults, `mil(techs)`, weapons stock
  (`stock[15]` = `Gd.WEAPONS`), walls, barracks, `fury` and a random factor. There's a ration draw on the
  attacking town's grain and meat (more with distance, less with trade roads).
- Results: `casualties()` kills or wounds named men (veterans get `F_VETERAN`). The winner loots 40% of
  stock and ruins 1–4 buildings. A big win (A > 1.7·D, 50% chance) flips the town to the attacker
  (`sd.polity = att.id`).
- Peace comes randomly with war weariness (`r.weary / 220`). Then there's a truce and some leftover bad
  feeling.
- An army is drawn only as a moving dot: a `Traveller { kind: 'army' }` pushed to `S.travellers`, rendered
  by `src/render/map.ts` (flat) and `src/render3d/traffic.ts` (3D banners).

Everything above should be **replaced or absorbed** by the systems below. Keep the good bits: supply drawn
from real stocks, named casualties, veterans, generals.

## 3. What to build

Each phase lists what it must do and how to check it's done.

### Phase 1: Armies are real things on the map

- New state: `S.armies: Army[]`, with each army holding at least: `id, polity, commander (uid), soldiers
  (uid[]), home (settlement id), x, y (tile coords, float), path (tile[]), goal, supply (food carried),
  morale (0..1), strength cache, status ('mustering' | 'marching' | 'besieging' | 'fighting' | 'returning' |
  'disbanded'), war (rel key), raised (year)`.
- **Raising armies:** a polity at war musters from its towns.
  - **Professionals:** people with `Jb.SOLDIER` and the barracks.
  - **Levies:** able men, and women where the culture allows it (keep it simple: an era or culture flag),
    taken from their jobs. Levy size depends on era, government (band, chiefdom, kingdom, empire, republic),
    the ruler's legitimacy and how desperate things are.
  - **Levies cost the economy.** A farmer marching to war isn't farming: food production drops, and widows
    and orphans appear when they don't come back. Mark levied people (add a new `Ev.LEVIED` life event, plus a flag or
    an array) so job choice skips them while they're away.
- **Moving:** armies march along `astar()` paths (`src/sim/tiles.ts`). Speed depends on terrain
  (`B_MOVE`), roads (`lvl(i)`, so worn roads are faster), era (horses from `R_HORSE` and the techs, railways
  in the industrial age, engines later) and supply. Several tiles a year early on, many more later. If a year
  is too coarse for movement, step armies in sub-steps inside the yearly tick. Keep it cheap.
- **Supply:** armies carry food drawn from home stocks (`Gd.GRAIN`, `Gd.MEAT`). They eat by size each step
  and forage from land they cross (fertility and biome) or from enemy towns they reach. They run short far
  from home, and starving armies lose morale, desert and catch disease (soldiers die of `Dc.FEVER`).
- **Coming home:** surviving soldiers return to their towns and jobs as veterans (`F_VETERAN`, `Ev.BATTLE`
  events). Their wealth changes with any loot.
- **Check:** a headless test seeds two neighbouring peoples, forces a war (`startWar`), and prints each army's
  position, size, supply and morale for 30 years. Armies must visibly march, arrive, fight and come home, and
  soldier uids must stay consistent (dead soldiers removed, nobody in two armies at once).

### Phase 2: Why wars start, and how they end

- **Reasons** (store as `Rel.reason` plus a line for the log): border pressure, a ruler's ambition or
  cruelty, revenge for an old war (`warsFought`), a grudge between named rulers (the bonds system:
  `p.rival`/`p.grudge` in `src/sim/bonds.ts`), raiding for loot when hungry, religious difference (the
  `majority` teaching of the capital), claims on a town that used to be theirs, and civil war.
- **War aims:** raid for loot, take a named town, force tribute, or swallow the whole people. The aim drives
  where armies go.
- **War score and peace:** track battles won, towns taken, losses and weariness per side. Peace becomes
  likely when one side is clearly losing or both are exhausted. Terms come from the score: **tribute**
  (yearly payment from treasury or stocks for N years), **ceding towns**, **hostages** (a named noble
  child moves to the winner's capital), **marriage alliances** (marry a ruler's child into the other
  dynasty), or a **white peace**. Store treaties in state and enforce them yearly; breaking one hurts
  legitimacy and relations.
- **Alliances:** a simple defensive pact between friendly neighbours, so allies can join wars.
- **Check:** across a 4,000-year headless run (Section 5), the log shows varied war reasons, peace terms
  and treaties actually honoured or broken. Print counts of each.

### Phase 3: Field battles between named people

- Battles happen **when armies meet** (on the map, within a tile or two) or when an army reaches a defended
  town. No more teleporting nearest-pair clashes.
- **Strength:** number of soldiers × average skill × equipment (weapons stock per soldier; copper, bronze,
  iron, steel and gunpowder through `mil()`) × morale × the commander's skill and traits × terrain (hills
  and mountains favour defenders, rivers are hard to cross, forests break up cavalry) × supply × a modest
  random factor.
- **Outcomes:** a decisive win, a narrow win, a stalemate or a rout. Casualties are named people, killed or
  wounded (`P.health` drops, `Ev.WOUNDED`). Some are captured and ransomed or kept (keep it humane in tone:
  captives, ransom, exchange). Routed armies lose morale and stragglers.
- **Commanders matter:** they gain renown (`P.renown`) and earn epithets (`epithets` in `people.ts`, for
  example "the Lionheart" for a famous victory or "the Unlucky" after a rout). A commander killed in battle
  is logged.
- **History:** keep a permanent `S.battles` record (year, place tile, sides, commanders, sizes, losses,
  result, name). Name battles after the nearest settlement or river: "The Battle of Kaizupaepok". Important
  battles go in the chronicle (`log(...)`, importance 1–2).
- **Check:** in a long run, battle sizes and losses grow with era and population, better-equipped sides win
  more often (print win rates by `mil()` advantage), and defenders on hills win more.

### Phase 4: Sieges

- An army reaching a town with walls (`s.walls`, or `Bd.WALL` tiles) sets up a **siege** instead of an
  instant fight.
- **Each siege year:** the town eats its stores and the besiegers eat theirs. Disease can break out in
  either. The besieger can assault (costly, and better with siege techs: masonry, engineering, gunpowder) or
  starve the town out. Relief armies can come to the rescue.
- **When a town falls:** it's sacked or taken intact depending on the aim and the commander's traits (a cruel
  commander sacks). Survivors can flee as refugees to kin towns.
- **3D and flat map:** besieging armies sit as a camp ring around the town (see Phase 6).
- **Check:** walled towns hold out for several years, sieges end by assault, starvation, relief or peace,
  and starving the town shows in its food ratio and deaths.

### Phase 5: Aftermath

- **Occupation:** a conquered town keeps its culture and teaching. Grievance (`s.grievance`) rises under a
  foreign ruler, a named local leader can lead a **revolt** (reuse the speaker idea in
  `src/sim/community.ts`), and the town can break free or return to its old people.
- **Refugees:** families flee sacks and sieges to kin towns, carrying their history (events). Hook into
  the existing refugee movement in `src/sim/sim.ts` (search for "refugee").
- **Loss at home:** widows remarry later, orphans are taken in by relatives, and veterans have wounds
  and standing (a veteran's renown matters for leadership through `bestCommoner` in `polity.ts`).
- **Memory:** rulers and towns remember who wronged them. Old wars make new wars likelier for a few
  generations, and towns raise war memorials (a monument building or an event; reuse the benefactor
  sponsorship in `src/sim/institutions.ts` if it fits).
- **Check:** in a long run, conquered towns revolt sometimes but not always, and refugee counts show in the
  log after sacks.

### Phase 6: Make it visible

- **Flat map** (`src/render/map.ts`): armies as banners in their people's colour (`G.polCol`) with size shown,
  their marching path, siege camps around towns, and crossed-swords markers at recent battle sites.
- **3D globe** (`src/render3d/`): at close zoom, armies are blocks of instanced soldier figures in formation
  (reuse `personModel` from `models.ts`, coloured by people) with a banner bearer. They march along their
  path, siege camps are tents (add a low-poly tent in `models.ts`) ringing the town, and fresh battlefields
  leave scorched ground for a few years. From orbit, armies are small banners (see `traffic.ts`). Use
  `frameAt()` from `height.ts` to place things on the ground. One unit is one tile, +y is up.
- **Getting the data to the main thread:** add armies, sieges and recent battles to the worker's `frame`
  message in `src/sim/worker.ts` (keep it small: ids, positions, sizes, colours, status). Mirror them on
  `G` in `src/state.ts`.
- **Panels** (`src/ui/panes.ts`, wired in `src/main.ts`):
  - **War panel:** current wars with reason, aim, score, armies, sieges and battles so far. Reach it from a
    people's panel and from the chronicle.
  - **Army panel:** click an army on either map to see the commander, soldiers (a scrollable list of
    names linked to their lives), supply, morale, where it's going and why.
  - **Battle report:** sides, commanders, sizes, losses, the named dead (first 20), and what it led to.
  - **Person panel:** a "Service" section listing wars and battles fought, wounds, and whether they were
    levied, captured or ransomed.
  - **Settlement panel:** sieges suffered, who holds it now, revolts.
  - **Timeline (history recording in `src/sim/history.ts`):** record battles and sieges so scrubbing the
    timeline shows them.
- **Check:** take headless screenshots with Playwright. Add `?debug` to the URL and use `window.__chron`
  (`G`, `map`, `globe`, `setSpeed`), then focus the globe camera on a besieged town and an army on the march.
  Look at the screenshots yourself and fix anything that looks wrong.

### Phase 7 (stretch, only if 1–6 are solid): War at sea

- Fleets with sailing and navigation: ships carry armies across water, sea battles happen, and blockades
  cut trade routes (`src/sim/trade.ts`).

## 4. Tuning targets (what "realistic" means here)

- Before agriculture, fights are small raids of a few dozen at most. Bronze and Iron Age wars involve
  hundreds to low thousands, and later eras much more (scaled to this world's population, about 150k people
  maximum).
- Most wars are short. A few drag on for decades. Peoples aren't at war every year, but 10–30% of living
  peoples being at war at any time is fine.
- Conquest should be possible but hard. Big empires form occasionally and break up again through revolt,
  civil war and succession crises.
- War must never wipe out world population. Check that total population still grows over the long run.
- Wars should **cost**: food prices rise at home during levies, towns near the front lose people, and famine
  can follow.

## 5. Test harness you must write

`tools/wartest.ts`, run with `npx tsx tools/wartest.ts <seed> <years>`. Load the Earth the same way
`tools/simtest.ts` does. Seed people by calling `godAct('spawn', lonlatToTile(lon, lat), 0, 100)` at every
entry of `ORIGINS` in `src/shared/data.ts`, then run the years. Every 250 years, print:

- the year, people, living peoples, era counts, and ms per year
- wars started and ended (with reason and peace-term counts), battles, sieges started, fallen, lifted and
  relieved, towns conquered, revolts, refugees
- the average and largest army size, total battle deaths, and the share of peoples at war
- three sample chronicle lines about war, with tokens stripped

Run it for at least 4,000 years on three seeds and tune until Section 4 holds. Paste the final numbers into
your last commit message. Also keep `tools/replaytest.ts` passing and `npm run simtest -- 2000 250` within
budget.

## 6. Definition of done

- Phases 1–6 work, with tests passing, and the build and replay test green.
- The sim stays within its performance budget, and the save version is bumped so old saves are rejected
  cleanly.
- `README.md` (file map: add any new files such as `src/sim/war.ts`), `ROADMAP.md` (rewrite the A4 row to
  say what's in and what's next) and `AGENTS.md` (any new rules) are updated.
- Everything is pushed to `main`, and the GitHub Pages deploy succeeded. Check the Actions tab.
- Leave a short summary at the end of `ROADMAP.md`'s war row: what you built, the numbers from your last
  test run, and the known gaps.

Good luck. Make war in Chronicle feel like history: messy, costly, personal and remembered.
