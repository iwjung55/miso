// Production only. Development must never install a cached copy of Vite.
export function offlineWorkers() {
  try {
    return navigator.serviceWorker;
  } catch {
    // Some private or embedded browsers expose the API but deny access.
    return undefined;
  }
}

export async function registerOffline() {
  const base = import.meta.env.BASE_URL;
  return offlineWorkers()?.register(base + 'sw.js', { scope: base, updateViaCache: 'none' });
}
