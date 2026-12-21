import { officialPhoto, sceneUrl } from "./campus-tour";
import { gardenBeds, orbitCamera, viewForBed } from "./garden-orbit";

const paths = {
  front: officialPhoto,
  a: sceneUrl(0),
  b: sceneUrl(1),
  d: sceneUrl(3),
  f: sceneUrl(5),
  nameplate: "/assets/schools/bongsun/nameplate.png",
  tree: "/assets/photoreal/large-tree-side.webp",
  pine: "/assets/photoreal/korean-pine-side.webp",
  crown: "/assets/photoreal/korean-pine-top.webp",
  paving: "/assets/photoreal/paving-texture.jpg",
  concrete: "/assets/photoreal/schoolConcrete-texture.jpg",
  sand: "/assets/photoreal/sand-texture.jpg",
};
const boseongPaths = {
  ...Object.fromEntries(
    Array.from("abcdef", (key) => [
      key,
      "/assets/schools/boseong/garden/" + key + ".webp",
    ]),
  ),
  "view-a": "/assets/schools/boseong/garden/view-a.webp",
  lawn: "/assets/photoreal/lawn-texture.jpg",
  tree: paths.tree,
  pine: paths.pine,
  crown: paths.crown,
  paving: paths.paving,
  concrete: paths.concrete,
  sand: paths.sand,
};
const pending = new Map<
  boolean,
  Promise<ReadonlyMap<string, HTMLImageElement>>
>();

// Use only same-origin source photography. A second canvas or view change shares the decoded set.
export function loadCampusPhotos(boseong = false) {
  const cached = pending.get(boseong);
  if (cached) return cached;
  const sources = boseong ? boseongPaths : paths;
  const photos = new Map<string, HTMLImageElement>();
  const loaded = Promise.all(
    Object.entries(sources).map(async ([name, url]) => {
      const image = new Image();
      image.decoding = "async";
      image.src = url;
      try {
        await image.decode();
        photos.set(name, image);
      } catch {
        /* The 2D renderer also supports a partial asset set. */
      }
    }),
  ).then(() => {
    if (photos.size !== Object.keys(sources).length) pending.delete(boseong);
    return photos;
  });
  pending.set(boseong, loaded);
  return loaded;
}

// Perspective is enabled only after the WebGL camera is ready, so the fallback,
// the hit test and the projected bed outlines always use the same coordinates.
export const frontAngle = 337;
export const frontElevation = 18;
export const bedAngle = (i: number) => [21, 214, 92, 160, 205, 155][i];
export const bedElevation = (i: number) => [28, 32, 30, 33, 34, 30][i];
export function schoolView(
  w: number,
  h: number,
  angle: number,
  pitch: number,
  zoom: number,
  focus: number,
  perspective: boolean,
) {
  const v = orbitCamera(w, h, angle, pitch, zoom, focus);
  const rise = Math.sin((pitch * Math.PI) / 180);
  if (focus < 0) {
    const lowView = Math.max(0, Math.min(1, (45 - pitch) / 27));
    v.y = 12 + lowView * 18;
    v.x += lowView * 10;
    if (perspective) v.distance = 660;
    v.scale =
      Math.min(w / (536 - lowView * 56), h / Math.max(251, 488 * rise + 70)) *
      zoom;
  } else {
    v.editBed = focus;
    v.y = 7;
    const [l, t, r, b] = gardenBeds[focus];
    const length = Math.max(r - l, b - t),
      span = Math.min(r - l, b - t);
    const a = ((angle - viewForBed(focus)) * Math.PI) / 180;
    const cos = Math.abs(Math.cos(a)),
      sin = Math.abs(Math.sin(a));
    const width = cos * length + sin * span,
      depth = sin * length + cos * span;
    if (perspective) v.distance = Math.max(153, length * 1.94);
    v.scale =
      Math.min(w / (Math.max(width, 57) + 18), h / (depth * rise + 40)) * zoom;
  }
  return v;
}
