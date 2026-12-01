import assert from 'node:assert/strict';
import { Bi, Gd, W, isWater } from '../src/shared/data';
import { S } from '../src/sim/state';
import { startWorld, tick } from '../src/sim/sim';
import { godAct } from '../src/sim/god';
import { startWar } from '../src/sim/polity';
import { checkpoint, restore } from '../src/sim/checkpoint';
import { tradeYear } from '../src/sim/trade';
import { armyYear } from '../src/sim/war';

S.biome.fill(Bi.DEEP);
for (const cx of [205, 227])
  for (let y = 195; y <= 205; y++) for (let x = cx - 3; x <= cx + 3; x++) S.biome[y * W + x] = Bi.GRASS;
startWorld(230);
for (const x of [205, 227]) godAct('spawn', 200 * W + x, 0, 100);
tick(false);
const [a, b] = S.pols;
for (const p of [a, b]) {
  p.techs.add('sailing');
  p.techs.add('navigation');
  for (const t of p.list) t.stock[Gd.GRAIN] = 1000;
}
startWar(a, b);
assert.equal(S.armies.length, 2);
assert.ok(S.armies.every((a) => a.ships && a.path.some((i) => isWater(S.biome[i]))));
const saved = structuredClone(checkpoint(new Map()));
let embarked = false;
for (let i = 0; i < 20; i++) {
  S.year++;
  armyYear();
  embarked ||= S.armies.some((a) => isWater(S.biome[a.y * W + a.x]));
}
assert.ok(embarked);
assert.ok(S.battles.some((b) => b.name.includes('Sea Battle')));
restore(saved);
S.armies.splice(1);
for (let k = 0; k < 10 && !S.blockades.size; k++) {
  S.year++;
  armyYear();
}
assert.ok(S.blockades.size);
const port = S.setts[[...S.blockades][0]],
  inland = S.setts.find((s) => s !== port)!;
inland.polity = port.polity;
S.routes = [{ a: port.id, b: inland.id, path: [port.tile, inland.tile] }];
port.price.fill(1);
inland.price.fill(1);
port.price[Gd.GRAIN] = 4;
inland.stock[Gd.GRAIN] = 1000;
const before = port.stock[Gd.GRAIN];
tradeYear(false);
assert.equal(port.stock[Gd.GRAIN], before);
S.blockades.clear();
tradeYear(false);
assert.ok(port.stock[Gd.GRAIN] > before);
console.log('Named fleets fought at sea. The blockaded port resumed trade when the fleet left.');
