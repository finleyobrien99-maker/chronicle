# Chronicle

**A god sim on the real Earth where every person lives a life.**

Play it: **https://finleyobrien99-maker.github.io/chronicle/**

It's 10,000 BCE. Small bands of hunter-gatherers are scattered across the real planet. You watch over one of them.
Everyone, yours included, lives on their own: they're born, grow up, learn a trade, marry, have children, move
away, go hungry, get rich, fight in wars, and die. Their towns are built by their economy, their rulers come from
real family lines, and their discoveries are made by actual people. You get 5 god actions a day to nudge them.

## What's simulated

- **Every person is an individual.** Each has parents, a spouse, children, a job, a skill level that grows with
  experience, savings, health, personality traits and a life story. Click anyone to read it.
- **Friends, rivals and patrons.** Neighbours become friends, fall out, or take youngsters under their wing.
  Grudges can end in murder or a stolen throne. Everyone weighs food, safety, belonging and standing when
  deciding whether to stay, move or flee.
- **A real economy.** Each settlement has a market with stocks and prices for 22 goods (grain, fish, timber, clay,
  pottery, cloth, tools, copper, tin, bronze, iron, weapons, gold, coal, steel, machinery…). Workers produce, crafters
  turn inputs into goods, households consume, prices follow supply and demand, and people drift towards the jobs
  that pay best. Merchants carry goods along roads from where they're cheap to where they're dear.
- **Towns grow from the work people do.** Farmers need fields, potters need kilns, smiths need forges, soldiers
  need barracks, families need homes. Buildings appear because of who lives and works there, and roads get worn
  in by footsteps and trade.
- **Real Earth.** Coastlines, mountains, deserts, forests, rivers and lakes come from NASA and Natural Earth data.
  Ore deposits include real historic ones (Cornish tin, Cypriot copper, Ruhr coal, Witwatersrand gold…).
- **History from the bottom up.** Farming starts where land and rivers allow it. Knowledge spreads between
  neighbours. Rulers are real people whose children inherit; dynasties end; revolutions happen. Wars kill real
  soldiers. Plagues spread along trade roads. Peoples split, merge, rise and vanish.

## God actions

Bountiful harvest · Touch a soul (make someone a prodigy) · Send a prophet · Exodus · Divine fury · Pestilence ·
Earthquake · Rain of gold. Five a day. In single player there's a "Next day" button; multiplayer will refill them
once a real day.

## Playing this version

Select **Create the world** to start with an empty Earth. Pick **Drop people** in the Powers tab, choose 10, 100 or 1,000, and click land: each drop becomes a new people (drop on a town to add newcomers to it). Every other god power is in the same tab, with no limits, and works on anyone: heroes, lightning, prophets, war and peace, harvests and blight, rain, drought, floods, forests, raising and sinking land, meteors, earthquakes, volcanoes and plague. Time runs on a real calendar: **1×** is real life (a second is a second), then a minute, an hour, a day, a month, a year or ten years a second, or **Max** (number keys 1–8 pick them, space pauses). At slow speeds people keep a daily round by the local sun (asleep at night, walking to work, home again), travellers move at road speeds, armies march across the year, news of the year's events arrives through it, and the globe and flat map show day and night. Select **3D Earth** to orbit the planet. **My people** takes you to the capital of the people you follow (click a town and choose **Watch over this people** to switch). Zoom in to inspect individual residents and buildings, use **Atlas** to find a settlement, or open **Timeline** to revisit a recorded year. **Save** writes a checkpoint in this browser. Reload and select **Resume saved world** to continue.

For a single-file edition, run `node tools/portable.mjs Chronicle.html` after installing dependencies. Open the resulting HTML file in Chrome or Edge. The worker, terrain and both renderers are embedded.

## Running it locally

```bash
npm install
npm run dev        # play at http://localhost:5173
npm run simtest -- 3000 250   # run 3,000 years headless and print stats (for balancing)
```

Every push to `main` builds and publishes to GitHub Pages automatically (see `.github/workflows/deploy.yml`).

## Rebuilding the Earth map

Only needed if you change `tools/build_earth.py`. Put these in `tools/earthsrc/` (ignored by git), then run
`python3 tools/build_earth.py --preview` (needs Pillow and numpy):
- `earth-topology.png` and `earth-blue-marble.jpg` from the `three-globe` npm package (`example/img/`)
- `ne_50m_land.geojson`, `ne_50m_lakes.geojson`, `ne_50m_rivers_lake_centerlines.geojson` from
  github.com/nvkelso/natural-earth-vector (`geojson/`)

## How it's built

- `src/sim/` runs in a Web Worker so the map stays smooth. All state lives in `state.ts`; people are stored as
  typed arrays (structure-of-arrays) so 150k+ individuals stay fast.
  - `sim.ts` the yearly tick: births, deaths, marriage, jobs, migration, towns splitting and moving
  - `economy.ts` markets, production, consumption, prices, wages, what gets built
  - `polity.ts` peoples, rulers and succession, research, diplomacy, war
  - `war.ts` musters named residents, provisions them and moves armies and fleets on the tile map
  - `treaties.ts` records war aims, scores, peace terms, hostages and tribute
  - `battle.ts`, `siege.ts` and `aftermath.ts` resolve battles, blockades, conquest, refugees and occupied towns
  - `warquery.ts` and `src/shared/war.ts` supply map snapshots and the reports shown by `src/ui/warpanes.ts`
  - `people.ts` names, families, life events, life stories
  - `bonds.ts` friends, rivals, patrons, and the needs behind people's choices
  - `community.ts` teachings, granary councils, grievances and spokespeople
  - `institutions.ts` guilds, moneylenders and debt, benefactors who pay for public works, wells and great fires
  - `god.ts` every god power, including dropping people and reshaping the land
  - `trade.ts`, `tiles.ts`, `query.ts`, `worker.ts`
- `src/shared/time.ts` the calendar, speeds, daily routines and the sun's position, shared by the worker and both maps
- `src/render/map.ts` draws the world with Canvas 2D: terrain, territories, buildings, roads, rivers, walking people.
- `src/render3d/` the 3D Earth (three.js): `height.ts` the land's shape, lakes and rivers; `terrain.ts` the surface
  patches and the one shader that paints land, sea, fields, yards and roads; `models.ts` low-poly buildings, trees,
  people and travellers; `flora.ts` forests near the camera; `sky.ts` stars, atmosphere, clouds and polar caps;
  `scene.ts` lighting, shadows, buildings, labels and picking.
- `src/ui/` the sidebar panels. `src/shared/data.ts` holds every table (biomes, goods, jobs, buildings, techs).
- `tools/build_earth.py` turns the source data into `public/earth/earth.png` (one pixel per map tile).

## Roadmap

The current milestone pairs individual memory and apprenticeship with a heightmapped 3D Earth. The [development roadmap](ROADMAP.md) lists playable features, rendering budgets and the remaining milestones through deep-time replay and multiplayer.

## Credits

Map data: NASA Blue Marble and topography (public domain, via the three-globe package), Natural Earth 1:50m land,
lakes and rivers (public domain). Fonts: Alegreya SC and Inter (Google Fonts).
