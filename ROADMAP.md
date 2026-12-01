# Chronicle roadmap

The first milestone pairs individual lives with an orbitable Earth. Later milestones pair each new simulation system with a view that explains its consequences. All dates and events come from the worker.

## Playable in this checkout

- The Earth starts empty. The player drops people (10, 100 or 1,000 at a time) anywhere on land: open land founds a new people (large drops spread over several camps), a town takes them in as newcomers. The first people dropped is followed in the Powers tab; any people can be followed instead.
- God powers are a sandbox: 26 powers in five groups (people, guiding, blessings and curses, nature, disasters), no limits, usable on anyone. Land-shaping powers (forest, green the land, raise and sink land, meteor craters, volcanoes) change the terrain the simulation uses, repaint both maps, rebuild the 3D ground and survive save and load. Hover shows each power's reach.
- Open **3D Earth**, drag to orbit, and use the wheel or zoom buttons to move from planet to settlement scale. **My people** centres the camera on the followed people's capital. At close zoom, instanced people travel between their simulated home and workplace. Click a figure to open their biography. The flat map remains available.
- The globe is a quadtree of terrain patches (five levels, skirted so there are no cracks) over a smooth height field built from the elevation raster. One material paints biomes with noise-warped edges, bare rock on steep slopes, snow above a latitude-dependent snowline, beaches, sea ice, rivers drawn as lines between river tiles, shore-depth sea colour with waves and a sun glint, and, near the camera, crop fields, joined-up town yards and roads read straight from the simulation's tiles. Lakes sit at the level of their lowest shore. Stars, an atmosphere rim, clouds and polar caps surround it.
- From orbit the globe draws up to 700 settlement markers and name labels for the biggest visible towns. Inside 0.3 Earth radii it draws up to 7,000 building tiles, nearest first, as low-poly models chosen by type and the age they were built in: hut clusters, cottages, townhouses, terraces and blocks for homes, plus temples, palaces, granaries, markets, harbours facing the water, mines, wells, guildhalls, factories and more. Walls join tower to tower, pastures hold flocks, and houses near a town's centre are a step grander. Forests, scrub and boulders are scattered by biome near the camera and cleared around farms and towns. A sun follows the view and casts shadows from buildings, trees and people. A **Graphics** button switches to a lighter mode (no shadows, fewer trees, simpler ground); the game switches on its own once if frames get slow.
- People remember going hungry. Recent hunger, raids, personality, living parents and trusted mentors affect migration. A novice can learn from a named practitioner. Years working together build trust and skill. A surviving spouse inherits savings. Apprenticeship, inheritance and migration appear in life stories.
- Use **Atlas** to find a place or people, or **Lives** to revisit a bookmarked person. **Save** stores a single local checkpoint including the RNG, typed arrays, history and bookmarks. **Resume saved world** restores it paused.

- People meet their neighbours each year. They make close friends, fall out with rivals in the same trade or over who should lead, and the well-off take promising youngsters under their wing as patrons. Friends mourn each other, patrons pass on money and skill, and grudges grow with envy and hunger until they fade, are made up, or end in murder. An heir's rival with a following can usurp the throne, and a ruler's rival leads breakaway towns in civil wars. Clients count towards who gets elected or picked as ruler.
- Each living person carries four needs on their panel: food, safety, belonging and standing. Lonely people drift away, families flee raided or plague-struck towns for safer neighbours, the ambitious chase jobs with status, and friends, patrons and shared teachings pull movers towards particular towns.

- Towns with a granary appoint up to three named residents to buy surplus grain from local taxes and release reserves during shortages. Inspect the town ledger to see the council, reserves and relief.
- A prophet can found a named teaching. Children inherit a caregiver's teaching, neighbours can convert one another, and hungry clergy can break away. A council speaker who teaches hospitality releases grain earlier in a shortage.

- Campaigns draw grain and meat from the attacking town. Distance raises ration requirements and road access reduces them. Short supplies weaken an attack. Wounds reduce health and surviving combatants carry a veteran flag.

- Toggle territories on the globe to inspect the worker's current ownership. Tile-targeted god actions preview the chosen ground with a ring and require confirmation before spending an action.

- Globe layers colour settlement markers by culture or local plurality of belief. The shocks layer desaturates land in active droughts and marks towns hit by plague in the last three years.

- The globe timeline records settlements every 50 years and survives save/load. Scrub population, location, culture and belief markers alongside recorded buildings, ruins, roads and borders. The worker sends the selected historical frame on demand.

- Sustained hunger, high taxes and raids build discontent. Discontented households can acquire a named spokesperson, influence secession and put that speaker in power. Inspect the town ledger for the current grievance.
- Farming and woodcutting deplete local soil and woodland. Lower use permits recovery. Plague survivors retain immunity to their last named illness, and granary councils can temporarily close trade roads after deaths.

- Rulers carry a claim from their actual accession. Grievances erode legitimacy. A capital's spokesperson can challenge an unpopular ruler. After peace, treaties enforce a truce and past wars leave a diplomatic penalty.

- Cultures carry six everyday words. Daughter cultures inherit and alter them, and active trade routes can transmit words between languages. Settlement inspection compares the local vocabulary with your own.

- The globe renders recorded caravan, settler and army journeys as carts on land, boats at sea and banners for armies in their people's colours.

## Simulation and presentation milestones

| Milestone | Next simulation work | Matching presentation and acceptance |
| --- | --- | --- |
| A0 / B0–B2 · Individual lives | Friends, rivals, patrons and need-driven moves are in. Next: graded opinions of more than one person, long-term family plans (dowries, arranged marriages, heirs groomed for a trade), and feuds that pass to children. | The first 1,600-person budget and offscreen ID picker are in place. Extend ruler, bookmark and family priority to veterans once campaigns track service. At distance show measured population and travel flows. |
| A1 / B1 · Town politics | Guilds form in Iron Age towns with a named master, dues, aid for hungry members, closed shops and guildhalls. Moneylenders charge interest, debtors can default and turn on their creditor, the rich pay for wells, temples and other public works for renown, wells cut plague, crowded towns can burn, and the well-off live in the middle of town. Next: councils, temple estates and militias with members and rules; factions with named leaders. | Town politics and personal standing show on the panels; the 3D view gives central houses grander styles and draws guildhalls and wells. Click any building up close to see who paid for it, the households living there (richest first, with their standing) and the people who work there; guildhalls show their guild. |
| A2 / B5 · Belief and language | Transmit and mutate propositions through contact, status and trauma. Model dialect distance, competing norms, gossip, punishment, clergy, calendars and schisms. | Toggle belief and language regions computed from adherents. Follow a prophet's influence from actual conversions. |
| A3 / B3 · Legitimacy | Model blood, election, conquest and divine claims, courts and coalitions. Connect tax ledgers to grievances. Remember treaties, tribute, hostages and marriage claims across generations. | Show claimed, contested and occupied territories. Inspect a claimant, supporters, taxes and grievances together. |
| A4 / B3 · War and aftermath | Named residents leave work to march, draw food, suffer wounds or captivity, and return as veterans. Battles, sieges, negotiated peace, refugees, kin fostering and revolts leave records linked to the people and towns involved. | Both maps show forces, siege camps and recent battlefields. Open a banner for the roll of names, or follow a report from the Chronicle to a soldier’s life. Next: occupation-driven language and belief change, and the political organisation of veterans. Across three 4,000-year worlds, 12,948 battles and 158 sieges left 133,657–134,242 people alive per world. Relief forces lifted 9 sieges. The 200-army stress test peaked at 3.29 ms for the army update. These long runs reached the Bronze Age. Iron and later levies were checked in a separate populated-world fixture. |
| A5 / B4 · Environmental shocks | Extend droughts with seasons, floods and cold periods. Model herds, soil, wood cover, immunity, quarantine and the demographic effects of disease. | Drive climate, ecology and illness overlays from measured state. Follow disrupted households and trade after a shock. |
| A6 / B6–B7 · Deep history | Connect invention to prerequisite skills, tools and contact. Evolve banking, bureaucracy and standing armies. Record collapse, recovery and the influence of ruins. | Preview a god action on its tile, confirm it and inspect the consequences. Add historical checkpoints, timeline scrubbing and layered ruins. Verify a 10,000-year save and replay. |

## Release gates and deferred work

- Keep Three.js in the presentation layer. The worker owns deterministic state. Renderers may skip frames or change detail without consuming simulation randomness.
- Run the fixed-seed 2,000-year benchmark on simulation changes. Compare time per 250 years, population, settlements and era progression. Target a mean tick below 60 ms near 150,000 people. Profile GPU frame times and memory separately on desktop and mobile.
- Keep near-camera figures at 1,600 maximum, matching the flat-map walker request. Benchmark the picking pass and story-priority ordering before raising this cap. Cap far armies by actual active campaigns once campaign state exists.
- Add ships, sea trade and overseas colonies after the local economic, political and terrain systems support them.
- Multiplayer comes last. A server can advance one authoritative world through rounds and send snapshots to the existing render adapter. Before launch, validate recovery, per-player action budgets, moderation and operating costs.
