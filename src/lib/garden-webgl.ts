import * as T from "three";
import { createGardenCampus } from "./garden-campus-model";
import { groundAnchor } from "./campus-tour";
import { isGravel } from "./florist";
import { isCutaway, type OrbitCamera, type OrbitItem } from "./garden-orbit";

// Square textures preserve the editor's contain-fit pivot even on wide cutouts.
function cutout(image: HTMLImageElement) {
  const c = document.createElement("canvas");
  c.width = c.height = 384;
  const ctx = c.getContext("2d")!;
  const f = c.width / Math.max(image.width, image.height);
  const w = image.width * f,
    h = image.height * f;
  ctx.drawImage(image, (384 - w) / 2, (384 - h) / 2, w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  const shade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  shade.addColorStop(0, "#ffffff9c");
  shade.addColorStop(0.5, "#ffffff53");
  shade.addColorStop(1, "#ffffff00");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(c);
}
function release(group: T.Object3D, cached: Iterable<{ dispose: () => void }>) {
  const resources = new Set<{ dispose: () => void }>(cached);
  group.traverse((obj) => {
    if (obj instanceof T.Mesh || obj instanceof T.Sprite) {
      if (obj instanceof T.InstancedMesh) resources.add(obj);
      if (obj instanceof T.Mesh) resources.add(obj.geometry);
      for (const m of Array.isArray(obj.material)
        ? obj.material
        : [obj.material]) {
        if (m.map) resources.add(m.map);
        resources.add(m);
      }
    }
  });
  resources.forEach((r) => r.dispose());
  group.clear();
}
export function createOrbitRenderer(
  canvas: HTMLCanvasElement,
  context: WebGL2RenderingContext,
  photos: ReadonlyMap<string, HTMLImageElement>,
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    context,
    alpha: true,
    antialias: true,
  });
  renderer.setClearColor(0xffffff, 0);
  const scene = new T.Scene();
  scene.background = new T.Color(0xc9dbdf);
  const camera = new T.PerspectiveCamera(40, 1, 1, 2600);
  const campus = createGardenCampus(T, photos);
  const skyline = campus.getObjectByName("skyline") as
    | T.Mesh<T.CylinderGeometry, T.MeshBasicMaterial>
    | undefined;
  const blocks = (["main", "annex", "gym", "link", "canopy"] as const).map(
    (name) => ({ name, group: campus.getObjectByName(name) }),
  );
  const light = new T.DirectionalLight(0xfff6e1, 1.85);
  light.position.set(-220, 360, -180);
  const plants = new T.Group();
  scene.add(
    campus,
    new T.HemisphereLight(0xfffdf9, 0xe2e4ff, 1.95),
    light,
    plants,
  );
  const textures = new Map<number, T.Texture>();
  const shade = shadowTexture();
  const plane = new T.PlaneGeometry(1, 1);
  const pose = new T.Object3D();
  pose.rotation.x = -Math.PI / 2;

  // Reuse the two sets of ground layers and sprites while editing. A separate
  // drawing order keeps just the student's work reachable behind school walls.
  function layers(editing: boolean) {
    const sprites: T.Sprite[] = [];
    const gravel = new Map<number, T.InstancedMesh>();
    let shadows: T.InstancedMesh | undefined;
    function stamps(
      previous: T.InstancedMesh | undefined,
      points: OrbitItem[],
      map: T.Texture,
      isShadow: boolean,
    ) {
      if (!points.length) {
        if (previous) previous.visible = false;
        return previous;
      }
      let mesh = previous;
      if (!mesh || mesh.instanceMatrix.count < points.length) {
        const material =
          mesh?.material ??
          new T.MeshBasicMaterial({
            map,
            color: isShadow ? 0x241d0c : 0xffffff,
            transparent: editing || isShadow,
            alphaTest: isShadow ? 0 : 0.22,
            depthTest: !editing,
            depthWrite: !editing && !isShadow,
          });
        if (mesh) {
          plants.remove(mesh);
          mesh.dispose();
        }
        const capacity = 2 ** Math.ceil(Math.log2(Math.max(32, points.length)));
        mesh = new T.InstancedMesh(plane, material, capacity);
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        mesh.frustumCulled = false;
        mesh.renderOrder = editing ? (isShadow ? 2 : 1) : isShadow ? -1 : 0;
        plants.add(mesh);
      }
      mesh.count = points.length;
      mesh.visible = true;
      for (let i = 0; i < points.length; i++) {
        const p = points[i];
        pose.position.set(p.x, isShadow ? 0.85 : 0.68, p.z);
        pose.scale.set(
          isShadow ? p.size * 0.84 : p.size,
          isShadow ? p.size * 0.51 : p.size,
          1,
        );
        pose.updateMatrix();
        mesh.setMatrixAt(i, pose.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      return mesh;
    }
    return (points: OrbitItem[]) => {
      const casts: OrbitItem[] = [];
      const stones = new Map<number, OrbitItem[]>();
      for (const p of points) {
        const map = textures.get(p.kind);
        if (!map) continue;
        if (isGravel(p.kind)) {
          if (!stones.has(p.kind)) stones.set(p.kind, []);
          stones.get(p.kind)!.push(p);
          continue;
        }
        const index = casts.length;
        let sprite = sprites[index];
        if (!sprite) {
          sprite = new T.Sprite(
            new T.SpriteMaterial({
              map,
              alphaTest: 0.11,
              depthWrite: false,
              depthTest: !editing,
            }),
          );
          sprite.renderOrder = editing ? 3 : 0;
          sprites.push(sprite);
          plants.add(sprite);
        }
        sprite.visible = true;
        sprite.material.map = map;
        sprite.material.rotation = (-p.rotation * Math.PI) / 180;
        sprite.scale.setScalar(p.size);
        sprite.position.set(p.x, 1.1, p.z);
        sprite.center.set(0.5, 1 - groundAnchor(p.kind));
        casts.push(p);
      }
      for (let i = casts.length; i < sprites.length; i++)
        sprites[i].visible = false;
      shadows = stamps(shadows, casts, shade, true);
      for (const [kind, mesh] of gravel)
        if (!stones.has(kind)) mesh.visible = false;
      for (const [kind, group] of stones)
        gravel.set(
          kind,
          stamps(gravel.get(kind), group, textures.get(kind)!, false)!,
        );
    };
  }
  const backdrop = layers(false),
    foreground = layers(true);
  function setGarden(
    items: OrbitItem[],
    images: Map<number, HTMLImageElement>,
    editablePlace?: number,
  ) {
    const fixed: OrbitItem[] = [],
      editable: OrbitItem[] = [];
    for (const item of items) {
      if (!textures.has(item.kind)) {
        const image = images.get(item.kind);
        if (!image?.naturalWidth) continue;
        textures.set(item.kind, cutout(image));
      }
      (item.place === editablePlace ? editable : fixed).push(item);
    }
    backdrop(fixed);
    foreground(editable);
  }
  function draw(view: OrbitCamera) {
    const { width, height, angle, elevation, scale, x, y, z } = view;
    if (canvas.width !== width || canvas.height !== height)
      renderer.setSize(width, height, false);
    const a = (angle * Math.PI) / 180,
      e = (elevation * Math.PI) / 180;
    const distance = view.distance ?? 660;
    camera.aspect = width / height;
    camera.fov =
      (2 * Math.atan(height / (2 * scale * distance)) * 180) / Math.PI;
    camera.position.set(
      x + distance * Math.cos(e) * Math.sin(a),
      y + distance * Math.sin(e),
      z - distance * Math.cos(e) * Math.cos(a),
    );
    for (const { name, group } of blocks)
      if (group) group.visible = !isCutaway(view, name);
    // At steep elevations the horizon leaves the frame. Never show the
    // vertical panorama from overhead as a ring cutting through the town.
    if (skyline) {
      skyline.material.opacity = T.MathUtils.clamp((35 - elevation) / 10, 0, 1);
      skyline.visible = skyline.material.opacity > 0;
    }
    camera.lookAt(x, y, z);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  return {
    draw,
    setGarden,
    dispose() {
      release(scene, [...textures.values(), shade, plane]);
      textures.clear();
      renderer.dispose();
    },
  };
}
