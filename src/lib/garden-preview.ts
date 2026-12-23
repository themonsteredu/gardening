import { design, type Plan } from "./florist";

export type GardenPreview = { plan: Plan; image: Blob; count: number };

// Drawing order matters when two plants overlap. Avoid serializing large gravel
// paths or depending on the order in which the editor assigned object keys.
export function sameGardenPlan(a: Plan, b: Plan): boolean {
  return a === b || (
    a.place === b.place && a.mood === b.mood &&
    a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h &&
    a.items.length === b.items.length && a.items.every((item, i) => {
      const other = b.items[i];
      return item.kind === other.kind && item.x === other.x && item.y === other.y &&
        item.size === other.size && item.rotation === other.rotation && item.stroke === other.stroke;
    })
  );
}

// One entry per class, student and bed. A blocked or full tablet database must
// never keep a student waiting for the editor or prevent a live submission.
function access(key: string, preview?: GardenPreview): Promise<GardenPreview | undefined> {
  return new Promise((resolve) => {
    let done = false;
    const timeout = setTimeout(() => finish(), 1200);
    function finish(value?: GardenPreview) {
      done = true;
      clearTimeout(timeout);
      resolve(value);
    }
    try {
      const open = indexedDB.open("gardening-ai-previews", 1);
      open.onupgradeneeded = () => open.result.createObjectStore("beds");
      open.onerror = open.onblocked = () => finish();
      open.onsuccess = () => {
        const db = open.result;
        try {
          if (done) return;
          const tx = db.transaction("beds", preview ? "readwrite" : "readonly");
          const store = tx.objectStore("beds");
          const read = preview ? undefined : store.get(key);
          if (preview) store.put(preview, key);
          tx.oncomplete = () => finish(read?.result);
          tx.onabort = tx.onerror = () => finish();
        } catch {
          finish();
        } finally {
          db.close();
        }
      };
    } catch {
      finish();
    }
  });
}

export async function loadGardenPreview(key: string): Promise<GardenPreview | undefined> {
  const saved = await access(key);
  if (!(saved?.image instanceof Blob) || !saved.image.size ||
      !/^image\/(png|jpeg|webp)$/.test(saved.image.type) ||
      (saved.count !== 1 && saved.count !== 2)) return;
  const plan = design.safeParse(saved.plan);
  if (plan.success && plan.data.items.length) return { ...saved, plan: plan.data };
}

export async function saveGardenPreview(key: string, preview: GardenPreview): Promise<void> {
  await access(key, preview);
}
