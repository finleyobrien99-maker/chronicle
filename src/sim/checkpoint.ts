import { S, People, Dead, Events } from './state';
import { epithets, titles } from './people';
import { restoreRng, rngState } from './rng';
import { lvl, markDirty, rebuildGrid } from './tiles';

const version = 10;
export function checkpoint(bookmarks: Map<number, string>) {
  return { version, state: S, rng: rngState(), titles, epithets, bookmarks };
}
type Checkpoint = ReturnType<typeof checkpoint>;
export function restore(saved: Checkpoint) {
  if (saved?.version !== version) throw Error('Unsupported save version.');
  Object.assign(S, saved.state);
  Object.setPrototypeOf(S.ppl, People.prototype);
  Object.setPrototypeOf(S.dead, Dead.prototype);
  Object.setPrototypeOf(S.ev, Events.prototype);
  titles.clear();
  for (const [uid, title] of saved.titles) titles.set(uid, title);
  epithets.clear();
  for (const [uid, name] of saved.epithets) epithets.set(uid, name);
  restoreRng(saved.rng);
  rebuildGrid();
  S.ownDirty = true;
  S.builtDirty = [];
  for (let i = 0; i < S.bT.length; i++) if (S.bT[i] || lvl(i)) markDirty(i);
  // repaint any land a god reshaped
  S.terraDirty = [];
  for (let i = 0; i < S.terraEdited.length; i++) if (S.terraEdited[i]) S.terraDirty.push(i);
  return saved.bookmarks;
}
async function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('chronicle-world', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('world');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export async function worldSlot(action: 'save' | 'load' | 'status', bookmarks = new Map<number, string>()) {
  const db = await database();
  try {
    return await new Promise<any>((resolve, reject) => {
      const tx = db.transaction('world', action === 'save' ? 'readwrite' : 'readonly');
      const store = tx.objectStore('world');
      const req =
        action === 'save'
          ? store.put(checkpoint(bookmarks), 'world')
          : action === 'status'
            ? store.getKey('world')
            : store.get('world');
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error ?? Error('Storage transaction failed.'));
    });
  } finally {
    db.close();
  }
}
