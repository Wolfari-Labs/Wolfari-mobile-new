type PendingCover = {
  controller: AbortController;
  result: Promise<string>;
  readers: number;
};

// A card and its thumbnail can request the same private photo on the same focus.
// Share only concurrent work within one profile. Never retain completed images.
const requests = new WeakMap<object, Map<string, PendingCover>>();

export function readCover(
  profile: object,
  tripId: string,
  revision: number,
  signal: AbortSignal,
  load: (signal: AbortSignal) => Promise<string>,
) {
  if (signal.aborted) return Promise.reject(new Error("Cover request cancelled"));
  const pending = requests.get(profile) ?? new Map<string, PendingCover>();
  requests.set(profile, pending);
  const key = JSON.stringify([tripId, revision]);
  let entry = pending.get(key);
  if (!entry) {
    const controller = new AbortController();
    const result = load(controller.signal).finally(() => {
      if (pending.get(key)?.controller === controller) pending.delete(key);
    });
    entry = { controller, result, readers: 0 };
    pending.set(key, entry);
  }
  const shared = entry;
  shared.readers++;
  const release = () => {
    if (--shared.readers === 0 && pending.get(key) === shared) {
      pending.delete(key);
      shared.controller.abort();
    }
  };
  signal.addEventListener("abort", release, { once: true });
  return shared.result.finally(() => signal.removeEventListener("abort", release));
}
