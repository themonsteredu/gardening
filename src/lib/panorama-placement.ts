import type { GardenItem, Point, Zone } from "./florist";
import { frontRect, type PhotoCamera } from "./garden-panorama";
import { groundSize } from "./campus-tour";

type Bounds = Pick<Zone, "x" | "y" | "w" | "h">;

const fullFrame = { x: 0, y: 0, w: 1, h: 1 };

// The original tour stores positions in the full front photo. A prepared
// classroom stores them relative to its bed, even while the panorama moves.
export function bedFrame(camera: PhotoCamera, bed: Bounds = fullFrame) {
  const view = frontRect(camera);
  return {
    x: view.x + bed.x * view.scale,
    y: view.y + bed.y * view.scale,
    w: bed.w * view.scale,
    h: bed.h * view.scale,
  };
}

export function bedPoint(frame: Bounds, point: Point) {
  return {
    x: (point.x - frame.x) / frame.w,
    y: (point.y - frame.y) / frame.h,
  };
}

export function bedAspect(bed: Bounds = fullFrame) {
  return (1672 * bed.w) / (941 * bed.h);
}

// Gravel spacing and hit testing use the visible sprite width, independent
// of camera zoom, the tablet's pixel ratio and the assigned bed's proportions.
export function brushDistance(from: GardenItem, to: Point, bed?: Bounds) {
  const aspect = bedAspect(bed);
  const diameter = bed ? from.size * Math.min(aspect, 1) : groundSize(from);
  return Math.hypot((to.x - from.x) * aspect, to.y - from.y) / diameter;
}
