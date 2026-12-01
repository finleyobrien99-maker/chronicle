import { tok, yearStr } from './panes';
import type { armyInfo, battleInfo, warInfo } from '../sim/warquery';

type Campaigns = ReturnType<typeof warInfo>;
type Army = NonNullable<ReturnType<typeof armyInfo>>;
type Battle = NonNullable<ReturnType<typeof battleInfo>>;
const back = '<button class="back" data-wars="-1">← Wars and peace treaties</button>';

function wars(list: Campaigns) {
  return (
    '<button class="back" data-view="chron">← Chronicle</button><h2>Wars and peace treaties</h2>' +
    (list
      .map(
        (w) => `<article><h3>${tok(w.att)} against ${tok(w.def)}</h3>
    <p class="sub">${yearStr(w.start)} – ${w.end === null ? 'present' : yearStr(w.end)}</p>
    <p>${tok(w.reason)} · War aim: ${tok(w.aim)}${w.place ? ' · ' + tok(w.place) : ''}</p>
    <p>War score ${w.balance > 0 ? '+' : ''}${Math.round(w.balance)} · ${w.terms ? tok(w.terms) : 'At war'}</p>
    ${w.armies.map((a) => `<button data-army="${a.id}">${a.n} troops · ${a.status}</button>`).join(' ')}
    ${w.sieges.map((s) => `<p>Siege of ${tok(s.town)} · ${tok(s.outcome)}</p>`).join('')}
    ${w.battles.map((b) => `<button data-battle="${b.id}">${tok(b.name)}</button>`).join(' ')}</article>`,
      )
      .join('') || '<p>No wars recorded.</p>')
  );
}
function army(a: Army) {
  return `${back}<h2>Army of ${tok(a.polity)}</h2><p class="sub">${a.size} troops · ${a.status}</p>
    <div class="kv"><span>Commander</span><b>${tok(a.commander)}</b><span>Raised in</span><b>${tok(a.home)}</b><span>Destination</span><b>${tok(a.goal)}</b><span>Food stores</span><b>${Math.floor(a.supply)} rations</b><span>Morale</span><b>${Math.round(a.morale * 100)}%</b></div>
    <p>${tok(a.reason)} · ${tok(a.aim)}</p><button data-locate-army="${a.id}">Show on map</button><h3>Muster roll</h3><p style="max-height:45vh;overflow:auto;line-height:1.7">${a.people.map(tok).join(', ')}</p>`;
}
function battle(b: Battle) {
  const side = (s: Battle['a']) =>
    `<h3>${tok(s.polity)}</h3><p>${s.size} under ${tok(s.commander)}. ${s.dead.length} dead, ${s.wounded} wounded and ${s.captured.length} captured.</p>${s.remembered.length ? '<p>Among the dead: ' + s.remembered.map(tok).join(', ') + '.</p>' : ''}`;
  return `${back}<h2>${tok(b.name)}</h2><p class="sub">${yearStr(b.year)} · ${tok(b.result)}</p>${side(b.a)}${side(b.b)}<h3>Aftermath</h3><p>${tok(b.aftermath)}</p>`;
}
export function campaignPane(kind: string, data: any) {
  if (kind === 'wars') return wars(data ?? []);
  if (!data) return back + '<p>This force has left the field.</p>';
  return kind === 'army' ? army(data) : battle(data);
}
