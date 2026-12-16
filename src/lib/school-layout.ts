import type { CampusModel } from "./campus-model";
import type { Zone } from "./florist";
import { overlappingZones } from "./school-draft";
export const MAX_LAYOUT_PHOTOS = 10;

export type SchoolLayout = {
  mapPhoto?: number;
  summary: string;
  northUp: boolean;
  views: { image: string; note: string; groundLine: number }[];
  landmarks: {
    name: string;
    kind: "building" | "field" | "path" | "green";
    x: number;
    y: number;
    w: number;
    h: number;
  }[];
  sites: {
    name: string;
    /** Indices into views. Only the first one carries these polygons. */
    photos: number[];
    x: number;
    y: number;
    certainty: "matched" | "estimated" | "unknown" | "teacher";
    note: string;
  }[];
  /** Six zone letters mapped to the site whose first photo defines their coordinates. */
  assignments: number[];
};

export function zonePhoto(
  campus: CampusModel | undefined,
  zone: number,
): string | undefined {
  const layout = campus?.layout;
  if (!layout) return campus?.frontPhoto;
  const site = layout.sites[layout.assignments[zone]];
  return site ? layout.views[site.photos[0]]?.image : undefined;
}

export function layoutOverlap(layout: SchoolLayout, zones: Zone[]) {
  const groups = new Map<number, Zone[]>();
  for (const [i, z] of zones.entries()) {
    const photo = layout.sites[layout.assignments[i]]?.photos[0];
    if (photo === undefined) continue;
    const group = groups.get(photo) ?? [];
    group.push(z);
    groups.set(photo, group);
  }
  return Array.from(groups.values()).some(overlappingZones);
}

export function siteZones(layout: SchoolLayout, index: number) {
  return layout.assignments.flatMap((v, i) => (v === index ? [i] : []));
}

export function layoutReady(layout: SchoolLayout, zones: Zone[]) {
  return (
    layout.sites.length > 0 &&
    layout.sites.every(
      (site, i) =>
        site.name.trim() &&
        site.photos.length > 0 &&
        layout.assignments.includes(i),
    ) &&
    layout.assignments.length === 6 &&
    zones.length === 6 &&
    zones.every(
      (z, i) =>
        z.outline && z.name.trim() && layout.sites[layout.assignments[i]],
    ) &&
    !layoutOverlap(layout, zones)
  );
}
