/**
 * Files waiting to be sent, kept on the phone (IndexedDB) so a message with a photo or a recording survives a closed
 * app or a reload. Where it can't be used (a private window, no room left) they live only while the app is open.
 */
const DB = 'clozest-chat'
const STORE = 'files'
const memory = new Map<string, Blob>()

let opening: Promise<IDBDatabase | null> | null = null
function open(): Promise<IDBDatabase | null> {
  opening ??= new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB, 1)
      request.onupgradeneeded = () => request.result.createObjectStore(STORE)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => resolve(null)
      request.onblocked = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
  return opening
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const db = await open()
  if (!db) return undefined
  return new Promise((resolve) => {
    try {
      const request = work(db.transaction(STORE, mode).objectStore(STORE))
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => resolve(undefined)
    } catch {
      resolve(undefined)
    }
  })
}

export async function keepBlob(key: string, blob: Blob): Promise<void> {
  memory.set(key, blob)
  await run('readwrite', (s) => s.put(blob, key))
}

export async function readBlob(key: string): Promise<Blob | null> {
  return memory.get(key) ?? ((await run<Blob | undefined>('readonly', (s) => s.get(key))) || null)
}

export async function dropBlob(key: string): Promise<void> {
  memory.delete(key)
  await run('readwrite', (s) => s.delete(key))
}

/** Signed out: nothing of theirs stays on a shared phone. */
export async function dropAllBlobs(): Promise<void> {
  memory.clear()
  await run('readwrite', (s) => s.clear())
}
