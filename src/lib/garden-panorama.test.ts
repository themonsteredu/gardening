import { it, expect, vi } from "vitest";
import sharp from "sharp";
import {
  wrapYaw,
  viewport,
  backUrl,
  overlap,
  backOverlap,
  photoFov,
  aimCamera,
  fitCamera,
  frontRect,
  home,
  paintPanorama,
  skyUrl,
  toPhoto,
} from "./garden-panorama";
import { sceneUrl } from "./campus-tour";

it("retains the entire garden after full turns in either direction", () => {
  expect(wrapYaw(-20)).toBe(340);
  for (const angle of [-720, 0, 360, 720]) {
    expect(viewport(angle)).toMatchObject({ start: 0, first: 1672, rest: 0 });
  }
});

it("anchors the same photo point during a simultaneous pinch and pan across 0°", () => {
  const start = { x: 0.35, y: 0.65 };
  const end = { x: 0.57, y: 0.42 };
  const camera = aimCamera(home, start, end, 2);
  expect(camera.yaw).toBeGreaterThan(300);
  expect(camera.zoom).toBe(2);
  const point = toPhoto(camera, end);
  expect(point.x).toBeCloseTo(start.x);
  expect(point.y).toBeCloseTo(start.y);
  expect(frontRect({ ...home, yaw: 360 })).toEqual(frontRect(home));
});

it("limits zoom and vertical motion to the available image, even without the extension", () => {
  expect(fitCamera({ yaw: 360, lift: 2, zoom: 0.5 }, false)).toEqual({
    yaw: 360,
    lift: 0,
    zoom: 1,
  });
  for (const direction of [-1, 1]) {
    const view = { ...home, lift: direction * 5, zoom: 8 };
    const clipped = fitCamera(view, false);
    expect(clipped.zoom).toBe(3);
    expect(clipped.lift).toBeCloseTo(direction / 3);
    const margin = direction > 0 ? 650 : 2048 - 650 - 941;
    expect(fitCamera(view).lift).toBeCloseTo(
      direction * (1 / 3 + margin / 941),
    );
  }
});

function paintCalls(view: typeof home) {
  const drawImage = vi.fn();
  const canvas = {
    getContext: () => ({ drawImage }),
  } as unknown as HTMLCanvasElement;
  const strip = { width: 3648, height: 2048 } as HTMLCanvasElement;
  paintPanorama(
    canvas,
    { strip, viewWidth: 1672, viewHeight: 941, extended: true },
    view,
  );
  return drawImage.mock.calls;
}

it("reaches both ends of the extended strip without sampling beyond it", () => {
  for (const zoom of [1, 1.6, 3]) {
    const [, , top] = paintCalls({ ...home, zoom, lift: 5 })[0];
    const [, , bottom, , height] = paintCalls({ ...home, zoom, lift: -5 })[0];
    expect(top).toBeCloseTo(0);
    expect(bottom + height).toBeCloseTo(2048);
    expect(height * zoom).toBeCloseTo(941);
  }
});

// Use the source and destination rectangles sent to canvas as an independent
// check on the placement overlay and its inverse (screen tap to garden point).
it("keeps the placement overlay aligned at the 306° wrap after zoom and lift", () => {
  const view = { yaw: 306, lift: 0.08, zoom: 1.75 };
  const calls = paintCalls(view);
  expect(calls).toHaveLength(2);
  const first = calls[0];
  const [, sx, sy, sw, sh, dx, dy, dw, dh] = calls[1];
  expect(sx).toBe(0);
  expect(first[5] + first[7]).toBe(dx);
  expect(dx + dw).toBe(1672);
  const overlay = frontRect(view);
  expect(Math.abs(overlay.x * 1672 - dx)).toBeLessThanOrEqual(0.5);
  expect(overlay.y * 941).toBeCloseTo(dy + ((650 - sy) * dh) / sh);
  const tap = toPhoto(view, { x: (dx + dw / 2) / 1672, y: 0.5 });
  expect(Math.abs(tap.x * 1672 - sw / 2)).toBeLessThan(0.5);
  expect(tap.y * 941).toBeCloseTo(sy + sh / 2 - 650);
});

it.each([0, 1, 2, 3, 4, 5])(
  "loads a 2:1 vertical extension for site %i",
  async (place) => {
    const { width, height } = await sharp(
      "public" + skyUrl(place).split("?")[0],
    ).metadata();
    expect(width).toBe(2 * height);
  },
);

it("scrolls continuously across both joins, including the reported 306° view", () => {
  const { total } = viewport(0);
  expect(viewport(photoFov).start).toBe(1672);
  expect(viewport(306).rest).toBeGreaterThan(0);
  for (let a = 0; a < 360; a++) {
    const { start, first, rest } = viewport(a);
    expect(first + rest).toBe(1672);
    expect(start + first).toBeLessThanOrEqual(total);
    if (rest) expect(start + first).toBe(total);
    const step = (viewport(a + 1).start - start + total) % total;
    expect(Math.abs(step - total / 360)).toBeLessThan(1);
  }
});

// A loop can match at 0° and 360° while cutting a building in half during a
// drag. Check the actual photographic overlaps on both sides of every site.
it.each([0, 1, 2, 3, 4, 5])(
  "shares the same scene landmarks at both ends of site %i",
  async (place) => {
    const front = sharp("public" + sceneUrl(place));
    const rear = sharp("public" + backUrl(place).split("?")[0]);
    const { width: w, height: h } = await front.metadata();
    const { width: b, height: k } = await rear.metadata();
    expect([w, h, b, k]).toEqual([1672, 941, 2172, 724]);
    for (const left of [false, true]) {
      const downsample = (
        img: typeof front,
        x: number,
        width: number,
        height: number,
      ) =>
        img
          .clone()
          .extract({ left: x, top: 0, width, height })
          .resize(18, 40, { fit: "fill" })
          .removeAlpha()
          .raw()
          .toBuffer();
      const [a, z] = await Promise.all([
        downsample(front, left ? 0 : w - overlap, overlap, h),
        downsample(rear, left ? b - backOverlap : 0, backOverlap, k),
      ]);
      const mean = a.reduce((n, v, i) => n + Math.abs(v - z[i]), 0) / a.length;
      expect(mean).toBeLessThan(20);
    }
  },
);
