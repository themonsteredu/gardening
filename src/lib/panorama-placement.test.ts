import { expect, it } from "vitest";
import { join } from "node:path";
import sharp from "sharp";
import {
  bedAspect,
  bedFrame,
  bedPoint,
  brushDistance,
} from "./panorama-placement";
import { frontRect, gardenPanoramaUrl, home, toPhoto } from "./garden-panorama";
import { zonePhoto } from "./school-layout";
import { groundSize } from "./campus-tour";
import { makeBoseongDraft } from "./scene-packs";
import { fits } from "./florist";
import { surveyDrop, surveyMove } from "./survey-orbit";

const cameras = [
  home,
  { yaw: 39, lift: 0.25, zoom: 1.8 },
  { yaw: 317, lift: -0.13, zoom: 2.95 },
  { yaw: 360, lift: 0, zoom: 1 },
];

it("pairs each prepared view with a different 2:1 panorama by photo, not seat", async () => {
  const { campus, zones } = makeBoseongDraft()!;
  campus.layout!.assignments.reverse();
  const files = zones.map((_, i) => gardenPanoramaUrl(zonePhoto(campus, i)!));
  expect(new Set(files).size).toBe(6);
  expect(files[0]).toMatch(/\/view-f\.webp$/);
  for (const file of files) {
    const { width, height } = await sharp(join(process.cwd(), "public", file)).metadata();
    expect(width).toBe(height * 2);
  }
  expect(() => gardenPanoramaUrl("/other-school/a.webp")).toThrow();
});

it("projects all six beds to the same point as the static photo, including after a pan and zoom", () => {
  for (const zone of makeBoseongDraft()!.zones) {
    for (const camera of cameras) {
      const rect = frontRect(camera);
      const frame = bedFrame(camera, zone);
      const point = { x: 0.38, y: 0.63 };
      const screen = {
        x: rect.x + (zone.x + point.x * zone.w) * rect.scale,
        y: rect.y + (zone.y + point.y * zone.h) * rect.scale,
      };
      expect(bedPoint(frame, screen).x).toBeCloseTo(point.x, 10);
      expect(bedPoint(frame, screen).y).toBeCloseTo(point.y, 10);
    }
    expect(bedFrame(cameras.at(-1)!, zone)).toEqual(bedFrame(home, zone));
    const start = surveyDrop(zone, { kind: 2, x: 0.5, y: 0.5, size: 0.21 })!;
    expect(fits(zone, surveyMove(zone, start, { x: 2, y: -1 }))).toBe(true);
    const rear = bedPoint(bedFrame({ ...home, yaw: 180 }, zone), {
      x: 0.5,
      y: 0.5,
    });
    expect(surveyDrop(zone, { ...start, ...rear })).toBeUndefined();
  }
});

it("retains full-frame tour coordinates and perspective when no custom bed is present", () => {
  const item = { kind: 18, size: 0.2, x: 0.2, y: 0.75 };
  for (const camera of cameras) {
    expect(bedPoint(bedFrame(camera), item)).toEqual(toPhoto(camera, item));
  }
  expect(
    brushDistance(item, { x: item.x, y: item.y + groundSize(item) }),
  ).toBeCloseTo(1);
});

it("keeps the gravel brush circular in rectangular custom beds", () => {
  const item = { kind: 18, size: 0.15, x: 0.2, y: 0.75 };
  for (const zone of [
    ...makeBoseongDraft()!.zones,
    { x: 0, y: 0, w: 0.2, h: 0.9 },
  ]) {
    const aspect = bedAspect(zone);
    const dy = item.size * Math.min(aspect, 1);
    expect(brushDistance(item, { ...item, y: item.y + dy }, zone)).toBeCloseTo(
      1,
    );
    expect(
      brushDistance(item, { ...item, x: item.x + dy / aspect }, zone),
    ).toBeCloseTo(1);
  }
});
