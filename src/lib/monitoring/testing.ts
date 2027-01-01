/** The offline queue, as the transport of Sentry leaves it. */
import { OFFLINE_QUEUE_DB, OFFLINE_QUEUE_STORE } from "./identity";

const settled = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

export async function seedQueue(count: number): Promise<IDBDatabase> {
  const request = indexedDB.open(OFFLINE_QUEUE_DB);
  request.onupgradeneeded = () =>
    request.result.createObjectStore(OFFLINE_QUEUE_STORE);
  const database = await settled(request);
  const store = database
    .transaction(OFFLINE_QUEUE_STORE, "readwrite")
    .objectStore(OFFLINE_QUEUE_STORE);
  for (let key = 1; key <= count; key += 1) {
    await settled(store.put(`envelope ${key}`, key));
  }
  return database;
}

export const queueSize = (database: IDBDatabase): Promise<number> =>
  settled(
    database
      .transaction(OFFLINE_QUEUE_STORE)
      .objectStore(OFFLINE_QUEUE_STORE)
      .count(),
  );
