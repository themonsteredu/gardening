import * as T from "three";
import { createGardenCampus } from "./garden-campus-model";
import { groundAnchor } from "./campus-tour";
import { isGravel } from "./florist";
import type { OrbitCamera, OrbitItem } from "./garden-orbit";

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
function release(group: T.Object3D) {
  const resources = new Set<{ dispose: () => void }>();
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
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    context,
    alpha: true,
    antialias: true,
  });
  renderer.setClearColor(0xffffff, 0);
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 2400);
  const light = new T.DirectionalLight(0xfff6e1, 1.85);
  light.position.set(-220, 360, -180);
  const plants = new T.Group();
  scene.add(
    createGardenCampus(T),
    new T.HemisphereLight(0xfffdf9, 0xe2e4ff, 1.95),
    light,
    plants,
  );
  function setGarden(
    items: OrbitItem[],
    images: Map<number, HTMLImageElement>,
  ) {
    release(plants);
    const marks = new Map<number, OrbitItem[]>();
    for (const p of items) {
      if (!images.has(p.kind)) continue;
      if (!marks.has(p.kind)) marks.set(p.kind, []);
      marks.get(p.kind)!.push(p);
    }
    const pose = new T.Object3D();
    const shadows: OrbitItem[] = [];
    for (const [kind, group] of marks) {
      const map = cutout(images.get(kind)!);
      if (isGravel(kind)) {
        const layer = new T.InstancedMesh(
          new T.PlaneGeometry(1, 1),
          new T.MeshBasicMaterial({ map, alphaTest: 0.22 }),
          group.length,
        );
        group.forEach((p, i) => {
          pose.position.set(p.x, 0.68, p.z);
          pose.scale.setScalar(p.size);
          pose.rotation.set(-Math.PI / 2, 0, 0);
          pose.updateMatrix();
          layer.setMatrixAt(i, pose.matrix);
        });
        plants.add(layer);
        continue;
      }
      const mats = new Map<number, T.SpriteMaterial>();
      group.forEach((p) => {
        if (!mats.has(p.rotation))
          mats.set(
            p.rotation,
            new T.SpriteMaterial({
              map,
              rotation: (-p.rotation * Math.PI) / 180,
              alphaTest: 0.11,
              depthWrite: false,
            }),
          );
        const sprite = new T.Sprite(mats.get(p.rotation)!);
        sprite.scale.setScalar(p.size);
        sprite.position.set(p.x, 1.1, p.z);
        sprite.center.set(0.5, 1 - groundAnchor(kind));
        plants.add(sprite);
        shadows.push(p);
      });
    }
    if (shadows.length) {
      const mesh = new T.InstancedMesh(
        new T.CircleGeometry(1, 18),
        new T.MeshBasicMaterial({
          color: 0x302917,
          transparent: true,
          opacity: 0.23,
          depthWrite: false,
        }),
        shadows.length,
      );
      mesh.renderOrder = -1;
      shadows.forEach((p, i) => {
        pose.position.set(p.x, 0.85, p.z);
        pose.scale.set(p.size * 0.34, p.size * 0.2, 1);
        pose.rotation.set(-Math.PI / 2, 0, 0);
        pose.updateMatrix();
        mesh.setMatrixAt(i, pose.matrix);
      });
      plants.add(mesh);
    }
  }
  function draw(view: OrbitCamera) {
    const { width, height, angle, elevation, scale, x, y, z } = view;
    if (canvas.width !== width || canvas.height !== height)
      renderer.setSize(width, height, false);
    const a = (angle * Math.PI) / 180,
      e = (elevation * Math.PI) / 180;
    camera.left = -(camera.right = width / (2 * scale));
    camera.bottom = -(camera.top = height / (2 * scale));
    camera.position.set(
      x + 1000 * Math.cos(e) * Math.sin(a),
      y + 1000 * Math.sin(e),
      z - 1000 * Math.cos(e) * Math.cos(a),
    );
    camera.lookAt(x, y, z);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  return {
    draw,
    setGarden,
    dispose() {
      release(scene);
      renderer.dispose();
    },
  };
}
