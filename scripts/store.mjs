// The steps of this world, kept in the game master's browser (IndexedDB), so that they survive a reload without
// growing the world.
const NAME = "sephrals-undo", STORE = "steps";

function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run(mode, action) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export const load = async world => (await run("readonly", store => store.get(world))) ?? [];
export const save = (world, steps) => run("readwrite", store => store.put(JSON.parse(JSON.stringify(steps)), world));
