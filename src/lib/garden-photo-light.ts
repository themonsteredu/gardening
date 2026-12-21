import * as T from "three";

// The shadows baked into the paving run in this direction too. The sun stays
// in campus coordinates when the student walks around the planting bed.
export const sunAngle = Math.atan2(220, 180);
const architecture = new Set([
  "main",
  "annex",
  "gym",
  "link",
  "canopy",
  "east",
  "rear",
  "west",
]);

export function campusLight(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  campus: T.Group,
) {
  const sky = new T.HemisphereLight(0xeff6ff, 0xeed9c9, 1.95);
  const sun = new T.DirectionalLight(0xfff3db, 2.35);
  if (campus.userData.school === "boseong")
    sun.target.position.set(300, 0, 271);
  else sun.target.position.set(187, 0, -50);
  sun.position.copy(sun.target.position).add(new T.Vector3(-220, 360, -180));
  scene.add(sky, sun, sun.target);
  sun.castShadow = true;
  const shadow = sun.shadow;
  shadow.mapSize.setScalar(
    Math.min(2048, renderer.capabilities.maxTextureSize),
  );
  Object.assign(shadow.camera, {
    left: -310,
    right: 310,
    bottom: -265,
    top: 265,
    near: 80,
    far: 840,
  });
  shadow.camera.updateProjectionMatrix();
  shadow.normalBias = 0.12;
  shadow.bias = -0.00016;
  shadow.radius = 1.35;
  shadow.intensity = 0.84;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  // Grade in the existing material pass so tablets don't have to store and
  // resolve another full-size color and depth buffer during a drag.
  const frame = { value: new T.Vector2() };
  const focus = { value: 1 };
  function grade(material: T.Material) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uFrame = frame;
      shader.uniforms.uFocus = focus;
      shader.fragmentShader =
        `uniform vec2 uFrame;
        uniform float uFocus;
      ` +
        shader.fragmentShader
          .replace(
            "#include <opaque_fragment>",
            `
            #ifdef PHOTO_FILL
              outgoingLight = mix(outgoingLight,diffuseColor.rgb,PHOTO_FILL);
            #endif
            #include <opaque_fragment>
        `,
          )
          .replace(
            "#include <fog_fragment>",
            `
            #include <fog_fragment>
            vec2 uvFrame = gl_FragCoord.xy * uFrame - 0.5;
            float distancePastBed = 1.0 / gl_FragCoord.w - uFocus;
            float haze = smoothstep(15.,510.,distancePastBed);
            float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))) - .5;
            vec3 photo = (gl_FragColor.rgb - .40) * 1.066 + .394;
            photo = mix(photo,vec3(.81,.87,.91),.27*haze);
            photo *= 1.016 - .21*dot(uvFrame,uvFrame);
            gl_FragColor.rgb = photo + grain * .017;
        `,
          );
    };
  }
  campus.traverse((obj) => {
    if (!(obj instanceof T.Mesh)) return;
    const mat = obj.material;
    if (mat instanceof T.Material) grade(mat);
    if (mat instanceof T.MeshLambertMaterial) {
      obj.castShadow = obj.receiveShadow = true;
      return;
    }
    if (!(mat instanceof T.MeshBasicMaterial) || mat.transparent) return;
    if (mat.alphaTest > 0) {
      obj.castShadow = true;
      return;
    }
    const yard = obj.name === "courtyard";
    if (!yard && !architecture.has(obj.parent?.name ?? "")) return;
    // Use the photograph for indirect light, preserving the source's own
    // shadows. A smaller lit component picks up windowsills, rails and eaves.
    if (!obj.geometry.hasAttribute("normal"))
      obj.geometry.computeVertexNormals();

    obj.material = new T.MeshLambertMaterial({
      side: mat.side,
      map: mat.map,
      vertexColors: mat.vertexColors,
      color: mat.color,
    });
    obj.material.defines = { PHOTO_FILL: yard ? 0.68 : 0.48 };
    grade(obj.material);
    obj.castShadow = !yard;
    obj.receiveShadow = true;
  });
  // The campus is static except for walls hidden by the editing camera.
  // Plant shadows have their own inexpensive instanced ground layer.
  const blockers = campus.children.filter((child) =>
    architecture.has(child.name),
  );
  let lastMask = -1;
  return {
    grade,
    update(width: number, height: number, distance: number) {
      frame.value.set(1 / width, 1 / height);
      focus.value = distance;
      const mask = blockers.reduce(
        (mask, child, i) => (child.visible ? mask | (1 << i) : mask),
        0,
      );
      renderer.shadowMap.needsUpdate = mask !== lastMask;
      lastMask = mask;
    },
    dispose() {
      sun.dispose();
    },
  };
}
