// Time as people live it: a calendar clock, the speeds you can watch it at, and the daily round of
// sleeping, walking to work and coming home. Shared by the worker and both renderers.
import { W, DEG } from './data';

export const YEAR_DAYS = 365;
// a new world starts on the spring equinox at eight in the morning
export const START_DAY = 79 + 8 / 24;

// sim days per real second for each speed button (0 = paused, last = as fast as it goes)
export const SPEED_DPS = [0, 1 / 86400, 1 / 1440, 1 / 24, 1, 365 / 12, 365, 3650, 150 * 365];
export const SPEED_LABEL = ['Pause', '1×', 'Minute', 'Hour', 'Day', 'Month', 'Year', '10 yrs', 'Max'];
export const SPEED_TITLE = ['Pause (space)', 'Real time: one second is one second', 'One second is one minute', 'One second is one hour', 'One second is one day',
  'One second is one month', 'One second is one year', 'One second is ten years', 'As fast as your computer can go'];
export const DEFAULT_SPEED = 6;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTH_START = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 365];
export function monthOf(day: number) { let m = 0; while (m < 11 && day >= MONTH_START[m + 1]) m++; return m; }
export const monthName = (day: number) => MONTHS[monthOf(day)];
export function dateOf(day: number) { const m = monthOf(day); return `${Math.floor(day - MONTH_START[m]) + 1} ${MONTHS[m]}`; }
const yearWord = (y: number) => y < 0 ? `${(-y).toLocaleString('en-GB')} BCE` : `${y || 1} CE`;
/** What the clock in the top bar says, as detailed as the speed allows. */
export function clockText(year: number, day: number, dps: number, localHour: number) {
  if (dps <= 1.01) {
    const h = Math.floor(localHour), m = Math.floor((localHour - h) * 60), sec = Math.floor(((localHour - h) * 60 - m) * 60), p2 = (n: number) => String(n).padStart(2, '0');
    // at real time and a minute a second the seconds tick too
    return `${dateOf(day)} ${yearWord(year)} · ${p2(h)}:${p2(m)}${dps > 0 && dps < 1 / 100 ? ':' + p2(sec) : ''}`;
  }
  if (dps <= 31) return `${monthName(day)} ${yearWord(year)}`;
  return yearWord(year);
}
/** Local solar hour at map column x, given the day counter (whole days plus a fraction past midnight UTC). */
export function localHour(day: number, x: number) {
  const lon = x * DEG - 180;
  return ((((day % 1) * 24 + lon / 15) % 24) + 24) % 24;
}
/** Where the sun is overhead: [longitude, latitude] in degrees. */
export function subsolar(day: number) {
  const lon = -(((day % 1) * 24) - 12) * 15;
  const lat = 23.44 * Math.sin((2 * Math.PI * (day - 80)) / YEAR_DAYS);
  return [((lon + 540) % 360) - 180, lat];
}

// ---------- the daily round ----------
function h(uid: number, k: number) { let x = Math.imul(uid ^ (k * 0x9e3779b9), 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; }
// people walk about six tiles an hour in town (the map is drawn at town scale up close)
const WALK_TILES_PER_HOUR = 6;
export interface Spot { x: number; y: number; state: 0 | 1 | 2; dx: number; dy: number }
/**
 * Where someone is at a given local hour: asleep at home at night (state 0, not drawn),
 * pottering about home or work (1), or walking between them (2).
 */
export function walkerAt(uid: number, home: number, work: number, hour: number, child: boolean, out: Spot): Spot {
  const jx = h(uid, 1) * .6 - .3, jy = h(uid, 2) * .6 - .3;
  const hx = home % W + .5 + jx, hy = Math.floor(home / W) + .5 + jy;
  let wx = work % W + .5 + jy * .7, wy = Math.floor(work / W) + .5 + jx * .7;
  if (wx - hx > W / 2) wx -= W; else if (hx - wx > W / 2) wx += W;
  const dist = Math.hypot(wx - hx, wy - hy), trip = Math.min(2, Math.max(.12, dist / WALK_TILES_PER_HOUR));
  const leave = (child ? 8.5 : 6.3) + h(uid, 3) * 1.8, back = leave + (child ? 6 : 8.5) + h(uid, 4) * 1.5;
  const wake = leave - .6 - h(uid, 5) * .6, bed = 20.5 + h(uid, 6) * 2.5;
  // a little shuffling about wherever they are
  const idle = (k: number) => Math.sin(hour * 2.3 + uid) * .08 * k;
  out.dx = 0; out.dy = 0;
  if (hour < wake || hour >= bed) { out.state = 0; out.x = hx; out.y = hy; return out; }
  if (hour < leave || hour >= back + trip) { out.state = 1; out.x = hx + idle(1); out.y = hy + idle(.7); return out; }
  const go = hour < leave + trip, ret = hour >= back;
  if (go || ret) {
    const t = go ? (hour - leave) / trip : (hour - back) / trip, s = t * t * (3 - 2 * t);
    const [ax, ay, bx, by] = go ? [hx, hy, wx, wy] : [wx, wy, hx, hy];
    out.state = 2; out.x = ax + (bx - ax) * s; out.y = ay + (by - ay) * s; out.dx = bx - ax; out.dy = by - ay; return out;
  }
  out.state = 1; out.x = wx + idle(1.3); out.y = wy + idle(1); return out;
}
// travel speeds on the road, in tiles a day (a tile is roughly 20 km)
export const TRAVEL_TILES_PER_DAY: Record<string, number> = { caravan: 1.3, settlers: .8, army: 1.1 };
