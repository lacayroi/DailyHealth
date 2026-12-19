export interface MySong { id: string; title: string; blob: Blob }

// Personal audio files stay in this browser; they are never uploaded or added to backups.
function store<T>(mode: IDBTransactionMode, run: (songs: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('suckhoe-music', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('songs', { keyPath: 'id' });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result, tx = db.transaction('songs', mode);
      const request = run(tx.objectStore('songs'));
      tx.oncomplete = () => { db.close(); resolve(request.result); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}
export const loadSongs = async () => (await store<MySong[]>('readonly', s => s.getAll())).sort((a, b) => a.title.localeCompare(b.title, 'vi'));
export const removeSong = (id: string) => store('readwrite', s => s.delete(id));
export async function addSong(file: File): Promise<void> {
  // Copy the bytes: a File picked on iOS may point to a temporary location.
  const blob = new Blob([await file.arrayBuffer()], { type: file.type || 'audio/mpeg' });
  await store('readwrite', s => s.put({ id: crypto.randomUUID(), title: file.name.replace(/\.[^.]+$/, ''), blob }));
}
