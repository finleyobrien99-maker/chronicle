// Static game data shared by the simulation (worker) and the UI (main thread).

export const W = 2048, H = 762, N = W * H;
export const LAT_N = 78, DEG = 360 / W;
export const START_YEAR = -10000;

// ---------- terrain ----------
export const enum Bi { DEEP, SHAL, LAKE, ICE, TUNDRA, TAIGA, FOREST, GRASS, STEPPE, DESERT, SAV, JUNGLE, MOUNT }
export const BIOME_NAME = ['Deep ocean', 'Shallow sea', 'Lake', 'Ice', 'Tundra', 'Taiga', 'Forest', 'Grassland', 'Steppe', 'Desert', 'Savanna', 'Jungle', 'Mountains'];
export const BIOME_COL: [number, number, number][] = [
  [18, 46, 62], [38, 92, 108], [52, 112, 140], [234, 238, 240], [148, 152, 132], [64, 92, 74], [60, 108, 58],
  [122, 158, 82], [168, 164, 110], [216, 190, 132], [186, 170, 98], [38, 98, 58], [124, 112, 102]];
// per tile: farming fertility, wild plant food, game animals, timber, movement cost
export const B_FERT = [0, 0, 0, 0, .05, .2, .55, 1, .45, .03, .6, .35, 0];
export const B_FORAGE = [0, 0, 0, 0, .2, .5, .9, .7, .4, .08, .8, 1, .1];
export const B_GAME = [0, 0, 0, .05, .5, .8, 1, .9, .8, .1, 1.1, .8, .3];
export const B_WOOD = [0, 0, 0, 0, 0, 1, 1, .1, .05, 0, .2, 1, .1];
export const B_MOVE = [99, 99, 99, 8, 1.6, 1.6, 1.5, 1, 1, 1.4, 1, 2.2, 6];
export const isWater = (b: number) => b <= 2;

export const R_COP = 1, R_TIN = 2, R_IRON = 4, R_COAL = 8, R_GOLD = 16, R_HORSE = 32, R_SALT = 64;
export const RES_NAMES: [number, string][] = [[R_COP, 'copper'], [R_TIN, 'tin'], [R_IRON, 'iron'], [R_COAL, 'coal'], [R_GOLD, 'gold'], [R_HORSE, 'wild horses'], [R_SALT, 'salt']];

// ---------- goods ----------
export const enum Gd { GRAIN, MEAT, FISH, FORAGE, WOOD, STONE, CLAY, FIBRE, POTTERY, CLOTH, TOOLS, COPPER, TIN, BRONZE, IRON, WEAPONS, GOLD, JEWELLERY, COAL, STEEL, MACHINERY, BRICKS }
export const NG = 22;
export interface GoodDef { name: string; base: number; food?: boolean; decay: number }
export const GOODS: GoodDef[] = [
  { name: 'Grain', base: 1, food: true, decay: .2 },
  { name: 'Meat', base: 1.4, food: true, decay: .45 },
  { name: 'Fish', base: 1.2, food: true, decay: .45 },
  { name: 'Wild food', base: .9, food: true, decay: .5 },
  { name: 'Timber', base: .6, decay: .05 },
  { name: 'Stone', base: .8, decay: 0 },
  { name: 'Clay', base: .4, decay: .02 },
  { name: 'Wool & flax', base: .9, decay: .1 },
  { name: 'Pottery', base: 2, decay: .08 },
  { name: 'Cloth', base: 3, decay: .1 },
  { name: 'Tools', base: 4, decay: .12 },
  { name: 'Copper', base: 4, decay: 0 },
  { name: 'Tin', base: 6, decay: 0 },
  { name: 'Bronze', base: 10, decay: .01 },
  { name: 'Iron', base: 7, decay: .02 },
  { name: 'Weapons', base: 12, decay: .06 },
  { name: 'Gold', base: 30, decay: 0 },
  { name: 'Jewellery', base: 50, decay: 0 },
  { name: 'Coal', base: 2, decay: 0 },
  { name: 'Steel', base: 15, decay: .01 },
  { name: 'Machinery', base: 60, decay: .08 },
  { name: 'Bricks', base: 1.5, decay: 0 },
];
export const FOODS = [Gd.GRAIN, Gd.MEAT, Gd.FISH, Gd.FORAGE];

// ---------- buildings ----------
export const enum Bd { NONE, CENTRE, HOUSE, FIELD, PASTURE, GRANARY, TEMPLE, WORKSHOP, MINE, MARKET, DOCK, BARRACKS, LIBRARY, PALACE, FACTORY, STATION, POWER, HOSPITAL, UNI, RUIN, WALL, KILN, LOOM, FORGE, QUARRY, LUMBER, WELL, GUILDHALL }
export const NB = 28;
export const BLD_NAME = ['', 'Town centre', 'Homes', 'Fields', 'Pastures', 'Granaries', 'Temples', 'Workshops', 'Mines', 'Markets', 'Harbours', 'Barracks', 'Libraries', 'Palace', 'Factories', 'Railway station', 'Power station', 'Hospitals', 'University', 'Ruins', 'Walls', 'Kilns', 'Weaving sheds', 'Forges', 'Quarries', 'Lumber camps', 'Wells', 'Guildhalls'];
// what the building costs to put up: [timber, stone, bricks, labour]
export const BLD_COST: [number, number, number, number][] = [
  [0, 0, 0, 0], [0, 0, 0, 0], [3, 0, 0, 2], [0, 0, 0, 1], [1, 0, 0, 1], [6, 4, 0, 6], [6, 12, 0, 12], [6, 2, 0, 5], [6, 2, 0, 6], [6, 4, 0, 6],
  [10, 4, 0, 8], [8, 10, 0, 10], [8, 12, 0, 14], [20, 40, 0, 40], [10, 0, 30, 25], [10, 10, 20, 25], [10, 10, 40, 40], [8, 4, 20, 20], [10, 10, 30, 30],
  [0, 0, 0, 0], [0, 6, 0, 3], [3, 4, 0, 5], [6, 1, 0, 4], [3, 6, 0, 6], [2, 0, 0, 3], [3, 0, 0, 2], [1, 5, 0, 4], [12, 14, 6, 16]];
// buildings that sit outside the built-up core of a town
export const OUTER = new Set<number>([Bd.FIELD, Bd.PASTURE, Bd.MINE, Bd.DOCK, Bd.RUIN, Bd.WALL, Bd.CENTRE, Bd.QUARRY, Bd.LUMBER]);
export const BLD_PX: ([number, number, number] | null)[] = [null, [255, 150, 70], [210, 112, 82], [212, 192, 100], [168, 196, 108], [226, 196, 140], [250, 246, 236],
  [200, 160, 120], [70, 64, 60], [245, 120, 90], [150, 110, 80], [150, 70, 60], [160, 190, 220], [255, 215, 120], [120, 120, 128], [180, 180, 186],
  [220, 224, 228], [255, 255, 255], [150, 180, 230], [96, 88, 80], [168, 162, 150], [196, 120, 80], [200, 190, 220], [90, 80, 80], [150, 146, 136], [120, 90, 60], [120, 170, 200], [228, 196, 120]];
export const HOUSE_PX: [number, number, number][] = [[150, 104, 66], [196, 140, 92], [204, 118, 84], [210, 112, 82], [214, 106, 80], [206, 98, 78], [190, 92, 74], [160, 80, 70], [196, 202, 210], [214, 220, 228]];
export const ROAD_PX: ([number, number, number] | null)[] = [null, [184, 150, 104], [156, 124, 92], [180, 180, 174], [84, 86, 92]];

// ---------- jobs ----------
export const enum Jb { CHILD, ELDER, FORAGER, HUNTER, FISHER, FARMER, HERDER, WOODCUTTER, QUARRIER, CLAYDIGGER, MINER, POTTER, WEAVER, TOOLMAKER, SMELTER, SMITH, JEWELLER, BRICKMAKER, FACTORY, BUILDER, MERCHANT, SOLDIER, PRIEST, SCHOLAR, NOBLE, DOCTOR }
export const NJ = 26;
export interface JobDef { name: string; plural: string; tech: string | null; kind: 'none' | 'land' | 'craft' | 'service'; bld: number; col: string }
export const JOBS: JobDef[] = [
  { name: 'Child', plural: 'Children', tech: null, kind: 'none', bld: Bd.HOUSE, col: '#f6e7c8' },
  { name: 'Elder', plural: 'Elders', tech: null, kind: 'none', bld: Bd.HOUSE, col: '#cfc8bc' },
  { name: 'Forager', plural: 'Foragers', tech: null, kind: 'land', bld: Bd.NONE, col: '#9bc26b' },
  { name: 'Hunter', plural: 'Hunters', tech: null, kind: 'land', bld: Bd.NONE, col: '#b5774a' },
  { name: 'Fisher', plural: 'Fishers', tech: null, kind: 'land', bld: Bd.DOCK, col: '#6fb2d6' },
  { name: 'Farmer', plural: 'Farmers', tech: 'agriculture', kind: 'land', bld: Bd.FIELD, col: '#e2cd6a' },
  { name: 'Herder', plural: 'Herders', tech: 'herding', kind: 'land', bld: Bd.PASTURE, col: '#d9e6b0' },
  { name: 'Woodcutter', plural: 'Woodcutters', tech: null, kind: 'land', bld: Bd.LUMBER, col: '#8a6a44' },
  { name: 'Quarrier', plural: 'Quarriers', tech: 'masonry', kind: 'land', bld: Bd.QUARRY, col: '#b8b2a6' },
  { name: 'Clay digger', plural: 'Clay diggers', tech: 'pottery', kind: 'land', bld: Bd.KILN, col: '#c98a5c' },
  { name: 'Miner', plural: 'Miners', tech: 'copper', kind: 'land', bld: Bd.MINE, col: '#6d6258' },
  { name: 'Potter', plural: 'Potters', tech: 'pottery', kind: 'craft', bld: Bd.KILN, col: '#d9925f' },
  { name: 'Weaver', plural: 'Weavers', tech: 'weaving', kind: 'craft', bld: Bd.LOOM, col: '#c7b6e8' },
  { name: 'Toolmaker', plural: 'Toolmakers', tech: null, kind: 'craft', bld: Bd.WORKSHOP, col: '#a8866a' },
  { name: 'Smelter', plural: 'Smelters', tech: 'bronze', kind: 'craft', bld: Bd.FORGE, col: '#e8743c' },
  { name: 'Smith', plural: 'Smiths', tech: 'bronze', kind: 'craft', bld: Bd.FORGE, col: '#ff9a52' },
  { name: 'Jeweller', plural: 'Jewellers', tech: 'currency', kind: 'craft', bld: Bd.WORKSHOP, col: '#f4d36b' },
  { name: 'Brickmaker', plural: 'Brickmakers', tech: 'masonry', kind: 'craft', bld: Bd.KILN, col: '#b5543c' },
  { name: 'Factory hand', plural: 'Factory hands', tech: 'industry', kind: 'craft', bld: Bd.FACTORY, col: '#8b93a3' },
  { name: 'Builder', plural: 'Builders', tech: 'agriculture', kind: 'service', bld: Bd.NONE, col: '#e0b46a' },
  { name: 'Merchant', plural: 'Merchants', tech: 'pottery', kind: 'service', bld: Bd.MARKET, col: '#ff7a5c' },
  { name: 'Soldier', plural: 'Soldiers', tech: 'agriculture', kind: 'service', bld: Bd.BARRACKS, col: '#d64b3a' },
  { name: 'Priest', plural: 'Priests', tech: 'agriculture', kind: 'service', bld: Bd.TEMPLE, col: '#f3efe2' },
  { name: 'Scholar', plural: 'Scholars', tech: 'writing', kind: 'service', bld: Bd.LIBRARY, col: '#7fa8d8' },
  { name: 'Noble', plural: 'Nobles', tech: 'bronze', kind: 'service', bld: Bd.PALACE, col: '#c9a2ff' },
  { name: 'Doctor', plural: 'Doctors', tech: 'medicine', kind: 'service', bld: Bd.HOSPITAL, col: '#ffffff' },
];

// ---------- people ----------
export const TRAITS = ['ambitious', 'cruel', 'wise', 'pious', 'greedy', 'brave', 'cautious', 'kind', 'curious', 'lazy', 'strong', 'charming'];
export const T_AMBITIOUS = 1, T_CRUEL = 2, T_WISE = 4, T_PIOUS = 8, T_GREEDY = 16, T_BRAVE = 32, T_CAUTIOUS = 64, T_KIND = 128, T_CURIOUS = 256, T_LAZY = 512, T_STRONG = 1024, T_CHARMING = 2048;
export const traitList = (mask: number) => TRAITS.filter((_, i) => mask & (1 << i));

// life events (stored compactly, rendered into a life story)
export const enum Ev { BORN, MARRIED, CHILD, JOB, MOVED, FOUNDED, RULER, INVENTED, BATTLE, WOUNDED, DIED, MASTER, RICH, WIDOWED, PRODIGY, EXODUS, PROPHET, HEIR, DEPOSED, CAPTURED, SURVIVED_PLAGUE, FAMINE, INHERITED, APPRENTICE, CONVERTED, FRIEND, RIVAL, PATRON, CLIENT, MOURNED, KILLED, FLED, RECONCILED, USURPED, GUILDMASTER, BORROWED, REPAID, DEFAULTED, FUNDED, FIRE, LEVIED, RETURNED, DESERTED }
export const DEATH_CAUSES = ['of old age', 'in childhood', 'of a fever', 'in childbirth', 'of hunger', 'of the plague', 'in battle', 'in a hunting accident', 'after a bad fall', 'of a winter sickness', 'of a wound that festered', 'of poison, some whisper', 'in an earthquake', 'peacefully in their sleep', 'at sea', 'of a weak heart', 'at the hands of a rival', 'in a great fire'];
export const enum Dc { OLD, CHILD, FEVER, CHILDBIRTH, HUNGER, PLAGUE, BATTLE, HUNT, FALL, WINTER, WOUND, POISON, QUAKE, SLEEP, SEA, HEART, MURDER, FIRE }

// ---------- technology ----------
export interface TechDef { id: string; n: string; c: number; r: string[]; inv: number; f?: (a: Agg) => number }
export interface Agg { pop: number; maxPop: number; fert: number; fr: number; river: number; water: number; grass: number; hills: number; forest: number; res: number; trade: number; spec: number; nS: number; scholars: number }
const cl = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
export const TECHS: TechDef[] = [
  { id: 'fire', n: 'Fire', c: 0, r: [], inv: Jb.FORAGER }, { id: 'tools', n: 'Stone tools', c: 0, r: [], inv: Jb.TOOLMAKER },
  { id: 'fishing', n: 'Fishing', c: 800, r: [], inv: Jb.FISHER, f: a => a.water > 3 || a.river > 2 ? 1.4 : .05 },
  { id: 'herding', n: 'Herding', c: 1500, r: [], inv: Jb.HUNTER, f: a => a.grass > 25 ? 1 + (a.res & R_HORSE ? .4 : 0) : .15 },
  { id: 'agriculture', n: 'Agriculture', c: 3000, r: [], inv: Jb.FORAGER, f: a => cl(a.fr / 10, .05, 2.2) },
  { id: 'pottery', n: 'Pottery', c: 4300, r: ['agriculture'], inv: Jb.FARMER },
  { id: 'weaving', n: 'Weaving', c: 4300, r: ['agriculture'], inv: Jb.HERDER },
  { id: 'sailing', n: 'Sailing', c: 7200, r: ['fishing'], inv: Jb.FISHER, f: a => a.water > 15 ? 1.3 : .1 },
  { id: 'wheel', n: 'The wheel', c: 7200, r: ['pottery'], inv: Jb.POTTER, f: a => a.grass > 30 ? 1.2 : .4 },
  { id: 'copper', n: 'Copper working', c: 6500, r: ['pottery'], inv: Jb.POTTER, f: a => a.res & R_COP ? 1.5 : .05 },
  { id: 'writing', n: 'Writing', c: 10800, r: ['pottery'], inv: Jb.MERCHANT, f: a => a.maxPop > 300 ? 1 + a.maxPop / 3000 : .08 },
  { id: 'bronze', n: 'Bronze', c: 5400, r: ['copper'], inv: Jb.MINER, f: a => a.res & R_TIN ? 1.6 : (a.trade ? .35 : .05) },
  { id: 'masonry', n: 'Masonry', c: 5400, r: ['agriculture'], inv: Jb.BUILDER, f: a => a.hills > 4 ? 1.2 : .4 },
  { id: 'iron', n: 'Iron working', c: 10500, r: ['bronze'], inv: Jb.SMITH, f: a => a.res & R_IRON ? 1.4 : .2 },
  { id: 'currency', n: 'Currency', c: 6300, r: ['writing', 'bronze'], inv: Jb.MERCHANT, f: a => a.trade ? 1.4 : .3 },
  { id: 'mathematics', n: 'Mathematics', c: 8400, r: ['writing'], inv: Jb.SCHOLAR },
  { id: 'philosophy', n: 'Philosophy', c: 10500, r: ['writing'], inv: Jb.SCHOLAR, f: a => a.maxPop > 1500 ? 1.2 : .25 },
  { id: 'engineering', n: 'Engineering', c: 8400, r: ['mathematics', 'masonry'], inv: Jb.BUILDER },
  { id: 'feudalism', n: 'Feudalism', c: 8400, r: ['iron', 'writing'], inv: Jb.NOBLE, f: a => (a.nS > 3 ? 1 : .4) * (a.res & R_HORSE ? 1.3 : 1) },
  { id: 'navigation', n: 'Navigation', c: 10500, r: ['sailing', 'mathematics'], inv: Jb.FISHER, f: a => a.water > 30 ? 1.2 : .2 },
  { id: 'paper', n: 'Paper', c: 6300, r: ['writing'], inv: Jb.WEAVER },
  { id: 'gunpowder', n: 'Gunpowder', c: 18900, r: ['feudalism', 'mathematics'], inv: Jb.SMITH },
  { id: 'printing', n: 'Printing', c: 12600, r: ['paper', 'engineering'], inv: Jb.SCHOLAR },
  { id: 'banking', n: 'Banking', c: 9450, r: ['currency', 'feudalism'], inv: Jb.MERCHANT, f: a => a.trade > 1 ? 1.3 : .4 },
  { id: 'astronomy', n: 'Astronomy', c: 12600, r: ['mathematics', 'philosophy'], inv: Jb.SCHOLAR },
  { id: 'science', n: 'Scientific method', c: 12600, r: ['printing', 'astronomy'], inv: Jb.SCHOLAR },
  { id: 'medicine', n: 'Medicine', c: 9450, r: ['science'], inv: Jb.SCHOLAR },
  { id: 'steam', n: 'Steam power', c: 12600, r: ['science', 'iron'], inv: Jb.SMITH, f: a => a.res & R_COAL ? 1.5 : .25 },
  { id: 'industry', n: 'Industry', c: 12600, r: ['steam', 'banking'], inv: Jb.MERCHANT },
  { id: 'railways', n: 'Railways', c: 6720, r: ['industry'], inv: Jb.FACTORY },
  { id: 'electricity', n: 'Electricity', c: 12600, r: ['industry'], inv: Jb.SCHOLAR },
  { id: 'combustion', n: 'Combustion engine', c: 10080, r: ['electricity'], inv: Jb.FACTORY },
  { id: 'flight', n: 'Flight', c: 6720, r: ['combustion'], inv: Jb.FACTORY },
  { id: 'computers', n: 'Computers', c: 12600, r: ['electricity', 'mathematics'], inv: Jb.SCHOLAR },
  { id: 'internet', n: 'The internet', c: 5040, r: ['computers'], inv: Jb.SCHOLAR },
  { id: 'spaceflight', n: 'Spaceflight', c: 8400, r: ['computers', 'flight'], inv: Jb.SCHOLAR }];
export const TECH: Record<string, TechDef> = Object.fromEntries(TECHS.map(t => [t.id, t]));
export const TECH_IDX: Record<string, number> = Object.fromEntries(TECHS.map((t, i) => [t.id, i]));
export const ERAS = ['Stone Age', 'Neolithic', 'Bronze Age', 'Iron Age', 'Classical age', 'Medieval age', 'Renaissance', 'Industrial age', 'Modern age', 'Information age'];
export const ERASTEP = [['agriculture'], ['bronze'], ['iron'], ['philosophy', 'currency'], ['feudalism'], ['printing'], ['industry'], ['electricity', 'combustion'], ['computers']];

// ---------- god actions ----------
export const ACTS = [
  { id: 'harvest', n: 'Bountiful harvest', d: 'Pick one of your settlements. Its farms, herds and wild food yield 60% more for 30 years.', t: 'own' },
  { id: 'genius', n: 'Touch a soul', d: 'Pick one of your people. They become a prodigy: masters of their trade, and their people make discoveries faster for their whole life.', t: 'person' },
  { id: 'prophet', n: 'Send a prophet', d: 'A prophet rises among your people: faster growth and no civil wars for 150 years.', t: 'none' },
  { id: 'exodus', n: 'Exodus', d: 'Pick empty land. Families from your nearest settlement follow a leader there to found a new home.', t: 'land' },
  { id: 'fury', n: 'Divine fury', d: 'Pick a foreign settlement. Your people go to war with its owners and fight half again as hard for 30 years.', t: 'foreign' },
  { id: 'plague', n: 'Pestilence', d: 'Pick any settlement. Plague strikes it and can spread along trade roads, even to you.', t: 'any' },
  { id: 'quake', n: 'Earthquake', d: 'Pick a spot. The ground shakes, toppling buildings and killing people for miles around.', t: 'land' },
  { id: 'gold', n: 'Rain of gold', d: 'Pick one of your settlements. Its people are showered with wealth and its market with gold.', t: 'own' },
] as const;

// Historic-ish homelands for the first bands. [name, lon, lat]
export const ORIGINS: [string, number, number][] = [
  ['Fertile Crescent', 38.6, 36.6], ['Nile valley', 31.2, 26.5], ['Yellow River', 113.0, 35.0], ['Indus valley', 68.5, 27.5],
  ['Yangtze', 114.5, 30.5], ['Mesoamerica', -97.5, 18.8], ['Andes', -72.0, -13.5], ['New Guinea', 144.0, -6.0],
  ['West Africa', -1.0, 9.0], ['Ethiopian highlands', 39.0, 9.5], ['Cornwall', -5.0, 50.4], ['Danube', 21.0, 45.0],
  ['Ganges', 82.0, 25.5], ['Mississippi', -90.0, 37.0], ['Anatolia', 33.0, 38.5], ['Japan', 136.0, 35.5],
  ['Pontic steppe', 38.0, 48.0], ['Siberia', 105.0, 54.0], ['Amazon', -60.0, -4.0], ['Great Lakes of Africa', 32.0, -2.0],
  ['Southern Africa', 28.0, -26.0], ['Australia', 146.0, -33.0], ['Pacific Northwest', -122.0, 47.0], ['Patagonia', -69.0, -42.0],
  ['Scandinavia', 15.0, 59.5], ['Iberia', -4.0, 40.0], ['Arabia', 44.0, 15.5], ['Mekong', 104.5, 15.0], ['Korea', 127.5, 37.0], ['Mexico valley', -99.0, 19.5],
];
export const lonlatToTile = (lon: number, lat: number) => { const x = Math.floor((lon + 180) / DEG), y = Math.floor((LAT_N - lat) / DEG); return y * W + x; };
