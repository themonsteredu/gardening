import { afterEach, expect, it, vi } from "vitest";
import {
  loadGardenPreview, sameGardenPlan, saveGardenPreview, type GardenPreview,
} from "./garden-preview";

const gravel = { kind: 18, x: 0.5, y: 0.6, size: 0.12, stroke: 1 };
const plant = { kind: 2, x: 0.4, y: 0.7, size: 0.2, rotation: 30 };
const plan = { place: 0, mood: 1, x: 0, y: 0, w: 1, h: 1, items: [gravel, plant] };
const preview: GardenPreview = { plan, image: new Blob(["test"], { type: "image/png" }), count: 1 };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("matches reordered properties but invalidates every change to a rendered plan", () => {
  const reordered = { stroke: 1, kind: 18, size: 0.12, y: 0.6, x: 0.5 };
  expect(sameGardenPlan(plan, { items: [reordered, plant], x: 0, w: 1, h: 1, y: 0, mood: 1, place: 0 })).toBe(true);
  for (const field of ["place", "mood", "x", "y", "w", "h"] as const) {
    expect(sameGardenPlan(plan, { ...plan, [field]: plan[field] + 1 })).toBe(false);
  }
  for (const items of [
    [plant, gravel], [gravel], [gravel, { ...plant, rotation: 31 }],
    ...(["kind", "x", "y", "size", "stroke"] as const).map(field =>
      [{ ...gravel, [field]: gravel[field] + 1 }, plant]),
  ]) expect(sameGardenPlan(plan, { ...plan, items })).toBe(false);
});

it("isolates students and zones, overwrites only the latest preview and ignores bad records", async () => {
  const beds = new Map<string, GardenPreview>();
  const store = {
    put: (data: GardenPreview, key: string) => beds.set(key, structuredClone(data)),
    get: (key: string) => ({ result: beds.get(key) }),
  };
  const db = {
    close() {},
    transaction() {
      const tx = { objectStore: () => store, oncomplete: () => {} };
      queueMicrotask(() => tx.oncomplete());
      return tx;
    },
  };
  vi.stubGlobal("indexedDB", { open() {
    const request = { result: db, onsuccess: () => {} };
    queueMicrotask(() => request.onsuccess());
    return request;
  } });
  await saveGardenPreview("student:A", preview);
  expect(await loadGardenPreview("student:B")).toBeUndefined();
  expect(await loadGardenPreview("other:A")).toBeUndefined();
  await saveGardenPreview("student:A", { ...preview, count: 2 });
  const restored = await loadGardenPreview("student:A");
  expect(restored?.count).toBe(2);
  expect(restored?.plan).toEqual(plan);
  expect(await restored?.image.text()).toBe("test");
  for (const invalid of [{ count: 0 }, { image: new Blob() }, { plan: { ...plan, items: [] } }]) {
    beds.set("student:A", { ...preview, ...invalid });
    expect(await loadGardenPreview("student:A")).toBeUndefined();
  }
});

it("leaves the editor available when storage is disabled or unresponsive", async () => {
  vi.stubGlobal("indexedDB", undefined);
  await saveGardenPreview("student:A", preview);
  expect(await loadGardenPreview("student:A")).toBeUndefined();
  vi.useFakeTimers();
  vi.stubGlobal("indexedDB", { open: () => ({}) });
  const read = loadGardenPreview("student:A");
  await vi.advanceTimersByTimeAsync(1500);
  expect(await read).toBeUndefined();
});
