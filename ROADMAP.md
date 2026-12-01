# Chronicle roadmap

The first milestone pairs individual lives with an orbitable Earth. Later milestones pair each new simulation system with a view that explains its consequences. All dates and events come from the worker.

## Playable in this checkout

- Choose a homeland, open **3D Earth**, drag to orbit, and use the wheel or zoom buttons to move from planet to settlement scale. **My people** centres the camera on the capital. At close zoom, instanced people travel between their simulated home and workplace. Click a figure to open their biography. The flat map remains available.
- The globe reads the same tile indices as the flat map. Four levels of quadtree refinement use the existing elevation raster. Biome colours and rivers use the full tile resolution. Polar areas outside the source extent are unplayable.
- The globe draws up to 700 settlement markers in one batch. Inside 0.3 Earth radii of the surface, it draws up to 4,096 buildings, nearest first, in a batch per occupied building type. Placement, grade and removal come from simulation tiles. A separate batch draws up to 4,096 worn road tiles.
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

- The globe renders recorded caravan, settler and army journeys as moving aggregates. Granaries, kilns, temples, civic centres and ruins have distinct silhouettes.

## Simulation and presentation milestones

| Milestone | Next simulation work | Matching presentation and acceptance |
| --- | --- | --- |
| A0 / B0–B2 · Individual lives | Friends, rivals, patrons and need-driven moves are in. Next: graded opinions of more than one person, long-term family plans (dowries, arranged marriages, heirs groomed for a trade), and feuds that pass to children. | The first 1,600-person budget and offscreen ID picker are in place. Extend ruler, bookmark and family priority to veterans once campaigns track service. At distance show measured population and travel flows. |
| A1 / B1 · Town politics | Give guilds, councils, temples, militias and lenders members, property and rules. Model local adjacency, fire, water and class geography. Track who funds wells, roads, granaries and walls. Give factions named leaders and grievances. | Follow the actual town layout. Add road ribbons, civic silhouettes and inspectable links from a building to its sponsors and workers. |
| A2 / B5 · Belief and language | Transmit and mutate propositions through contact, status and trauma. Model dialect distance, competing norms, gossip, punishment, clergy, calendars and schisms. | Toggle belief and language regions computed from adherents. Follow a prophet's influence from actual conversions. |
| A3 / B3 · Legitimacy | Model blood, election, conquest and divine claims, courts and coalitions. Connect tax ledgers to grievances. Remember treaties, tribute, hostages and marriage claims across generations. | Show claimed, contested and occupied territories. Inspect a claimant, supporters, taxes and grievances together. |
| A4 / B3 · War and aftermath | Recruit named levies from farms, supply them with grain, model wounds, veterans, sieges, peace terms, refugees and cultural change under occupation. | Draw army composition and supply routes from real campaign state. Show persistent damage, siege hunger and displacement. |
| A5 / B4 · Environmental shocks | Extend droughts with seasons, floods and cold periods. Model herds, soil, wood cover, immunity, quarantine and the demographic effects of disease. | Drive climate, ecology and illness overlays from measured state. Follow disrupted households and trade after a shock. |
| A6 / B6–B7 · Deep history | Connect invention to prerequisite skills, tools and contact. Evolve banking, bureaucracy and standing armies. Record collapse, recovery and the influence of ruins. | Preview a god action on its tile, confirm it and inspect the consequences. Add historical checkpoints, timeline scrubbing and layered ruins. Verify a 10,000-year save and replay. |

## Release gates and deferred work

- Keep Three.js in the presentation layer. The worker owns deterministic state. Renderers may skip frames or change detail without consuming simulation randomness.
- Run the fixed-seed 2,000-year benchmark on simulation changes. Compare time per 250 years, population, settlements and era progression. Target a mean tick below 60 ms near 150,000 people. Profile GPU frame times and memory separately on desktop and mobile.
- Keep near-camera figures at 1,600 maximum, matching the flat-map walker request. Benchmark the picking pass and story-priority ordering before raising this cap. Cap far armies by actual active campaigns once campaign state exists.
- Add ships, sea trade and overseas colonies after the local economic, political and terrain systems support them.
- Multiplayer comes last. A server can advance one authoritative world through rounds and send snapshots to the existing render adapter. Before launch, validate recovery, per-player action budgets, moderation and operating costs.
