import type { CampusModel } from "./campus-model";
import { groundAnchor, groundAsset } from "./campus-tour";
import { clamp, isGravel, isTree, type Plan, type Zone } from "./florist";
import { zonePhoto } from "./school-layout";
import { photoPitch, surveyView } from "./survey-orbit";

// Only a site's first photo defines coordinates. Another angle of the same
// place is useful for identification but never inherits its planting markers.
export function surveyShots(campus: CampusModel, plans: Plan[]) {
  const layout = campus.layout;
  const opening = layout
    ? layout.views.find((_, i) => i !== layout.mapPhoto)?.image
    : campus.frontPhoto;
  const groups = new Map<string, Plan[]>();
  if (!opening) throw Error("학교 전경 사진을 확인해 주세요.");
  groups.set(opening, []);
  for (const plan of plans) {
    const image = zonePhoto(campus, plan.place);
    if (!image) throw Error("화단과 연결된 사진을 확인해 주세요.");
    const group = groups.get(image) ?? [];
    group.push(plan);
    groups.set(image, group);
  }
  let closing = opening;
  for (const [image, group] of groups)
    if (group.length > groups.get(closing)!.length) closing = image;
  const views = new Map<number, string>([
    [-2, opening],
    [-1, closing],
  ]);
  for (const [image, group] of groups)
    for (const p of group) views.set(p.place, image);
  return { groups, views };
}

// Work in the editor's original photo plane. Keep a single optical transform
// for the photo, ground shadows and cutouts, including for before/after shots.
function gardenLayer(
  photo: HTMLImageElement,
  zones: Zone[],
  plans: Plan[],
  images: Map<string, HTMLImageElement>,
) {
  const w = photo.naturalWidth,
    h = photo.naturalHeight;
  const view = surveyView(w, h, w / h, 0, 0, photoPitch, 1 / 0.96);
  const marks = plans
    .flatMap((plan) => {
      const z = zones[plan.place];
      return plan.items.map((item) => ({
        ...view.locate(z, item),
        size: view.span(z) * item.size,
        item,
        gravel: isGravel(item.kind),
      }));
    })
    .sort((a, b) => Number(b.gravel) - Number(a.gravel) || a.y - b.y);

  // A single current-shot layer keeps long gravel strokes inexpensive on tablets.
  const layer = document.createElement("canvas");
  const scale = Math.min(2, 2400 / Math.max(w, h));
  layer.width = Math.round(w * scale);
  layer.height = Math.round(h * scale);
  const ctx = layer.getContext("2d");
  if (!ctx) throw Error("정원을 그릴 수 없어요.");
  ctx.scale(layer.width / w, layer.height / h);
  for (const { x, y, size, item, gravel } of marks) {
    const rotation = ((item.rotation ?? 0) * Math.PI) / 180;
    const img = images.get(groundAsset(item.kind))!;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    if (gravel) {
      ctx.scale(1, view.tilt);
      ctx.rotate(rotation);
    } else {
      ctx.save();
      ctx.scale(0.46, view.tilt * (isTree(item.kind) ? 0.15 : 0.24));
      const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      shadow.addColorStop(0, "#1b120ada");
      shadow.addColorStop(1, "#1b120a00");
      ctx.fillStyle = shadow;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
      const facing = Math.cos(rotation);
      ctx.scale((facing < 0 ? -0.74 : 0.74) + 0.26 * facing, 1);
    }
    ctx.drawImage(img, -0.5, -groundAnchor(item.kind), 1, 1);
    ctx.restore();
  }
  return layer;
}

export function surveyFilmFrame(
  width: number,
  height: number,
  photoWidth: number,
  photoHeight: number,
  progress: number,
  zone?: Zone,
  items: Plan["items"] = [],
) {
  const t = clamp(progress);
  const ease = t * t * (3 - 2 * t);
  // Keep the selected plants above the film's lower caption.
  const safeHeight = zone ? height * 0.82 : height;
  const fit = Math.min(width / photoWidth, safeHeight / photoHeight);
  const fill = Math.max(width / photoWidth, height / photoHeight);
  // Portrait photos keep their natural aspect. Close-ups reserve room over
  // the bed for trees and ease the lens toward the selected team's work.
  let top = zone?.y ?? 0;
  if (zone) {
    const view = surveyView(
      photoWidth,
      photoHeight,
      photoWidth / photoHeight,
      0,
      0,
      photoPitch,
      1 / 0.96,
    );
    const span = view.span(zone) / photoHeight;
    for (const item of items)
      top = Math.min(
        top,
        zone.y + item.y * zone.h - groundAnchor(item.kind) * span * item.size,
      );
    top = Math.max(0, top);
  }
  const extent = zone ? zone.y + zone.h - top : 1;
  const zoom = zone
    ? Math.min(
        fit * 4,
        (0.78 * width) / (zone.w * photoWidth),
        (0.8 * safeHeight) / (extent * photoHeight),
      )
    : Math.min(fill, fit * 1.12);
  const scale =
    Math.max(fit, zoom) * (zone ? 1 + ease * 0.1 : 1 + ease * 0.045);
  const w = photoWidth * scale,
    h = photoHeight * scale;
  const x = zone ? zone.x + zone.w / 2 : 0.5;
  const y = zone ? top + extent * 0.46 : 0.56;
  function offset(whole: number, image: number, center: number) {
    if (image <= whole) return (whole - image) / 2;
    return Math.min(0, Math.max(whole - image, whole / 2 - image * center));
  }
  return { x: offset(width, w, x), y: offset(safeHeight, h, y), w, h };
}

export async function createSurveyFilm(
  canvas: HTMLCanvasElement,
  campus: CampusModel,
  zones: Zone[],
  plans: Plan[],
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const { views, groups } = surveyShots(campus, plans);
  if (plans.some((p) => !zones[p.place]))
    throw Error("화단 위치를 확인해 주세요.");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("영상을 그릴 수 없어요.");
  const images = new Map<string, HTMLImageElement>();
  let last: HTMLImageElement | undefined;
  let layer: HTMLCanvasElement | undefined;
  let backdrop: HTMLCanvasElement | undefined;
  function clearShot() {
    if (layer) layer.width = layer.height = 0;
    if (backdrop) backdrop.width = backdrop.height = 0;
    last = layer = backdrop = undefined;
  }
  function dispose() {
    signal.removeEventListener("abort", dispose);
    for (const image of images.values()) image.removeAttribute("src");
    images.clear();
    clearShot();
  }
  signal.addEventListener("abort", dispose, { once: true });
  async function load(src: string) {
    const image = new Image();
    image.crossOrigin = "anonymous";
    images.set(src, image);
    image.src = src;
    await image.decode();
  }
  const urls = new Set(groups.keys());
  for (const plan of plans)
    for (const item of plan.items) urls.add(groundAsset(item.kind));
  try {
    await Promise.all(Array.from(urls, load));
    signal.throwIfAborted();
  } catch {
    dispose();
    signal.throwIfAborted();
    throw Error(
      "학교 사진과 식물 이미지를 불러오지 못했어요. 다시 시도해 주세요.",
    );
  }

  const { width, height } = canvas;
  function draw(place: number, progress: number, before: boolean) {
    signal.throwIfAborted();
    const src = views.get(place);
    const photo = src && images.get(src);
    if (!photo) throw Error("장면에 연결된 학교 사진을 확인해 주세요.");
    const { naturalWidth: w, naturalHeight: h } = photo;
    const frame = surveyFilmFrame(
      width,
      height,
      w,
      h,
      place === -1 ? 1 - progress : progress,
      place < 0 ? undefined : zones[place],
      plans.find((plan) => plan.place === place)?.items,
    );
    if (photo !== last) {
      clearShot();
      last = photo;
    }
    const c = ctx!;
    c.save();
    c.fillStyle = "#163c31";
    c.fillRect(0, 0, width, height);
    if (frame.w < width || frame.y + frame.h < height) {
      if (!backdrop) {
        backdrop = document.createElement("canvas");
        backdrop.width = Math.ceil(width / 8);
        backdrop.height = Math.ceil(height / 8);
        const blur = backdrop.getContext("2d")!;
        const ratio = Math.max(backdrop.width / w, backdrop.height / h) * 1.4;
        blur.filter = "blur(8px)";
        blur.drawImage(
          photo,
          (backdrop.width - w * ratio) / 2,
          (backdrop.height - h * ratio) / 2,
          w * ratio,
          h * ratio,
        );
      }
      c.globalAlpha = 0.45;
      c.drawImage(backdrop, 0, 0, width, height);
      c.globalAlpha = 1;
    }
    c.drawImage(photo, frame.x, frame.y, frame.w, frame.h);
    const group = groups.get(src)!;
    if (!before && group.length) {
      layer ??= gardenLayer(photo, zones, group, images);
      c.drawImage(layer, frame.x, frame.y, frame.w, frame.h);
    }
    c.restore();
  }
  return { draw, dispose };
}
