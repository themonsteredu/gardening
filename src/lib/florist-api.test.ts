import { expect, it, vi } from "vitest";
import sharp from "sharp";
import { POST } from "@/app/api/florist/route";
import { rm } from "node:fs/promises";
import * as classes from "@/lib/school-class-server";
import { sceneUrl, tourZones } from "@/lib/campus-tour";
import { applyGardenLighting } from "./garden-relight";
import { bedToPhoto } from "./garden-orbit";
import { BONGSUN_CAMPUS } from "@/lib/campus-model";
import { defaults } from "@/lib/florist";
it("protects the custom school crop and the shade tree if the model returns solid red", async () => {
  const make = (background: string) =>
    sharp({ create: { width: 200, height: 200, channels: 3, background } })
      .png()
      .toBuffer();
  const photo = (await make("white")).toString("base64");
  const output = (await make("red")).toString("base64");
  const read = vi.spyOn(classes, "readSchoolClass").mockResolvedValue(
    Response.json({
      project: {
        status: "open",
        zones: [
          {
            x: 0.25,
            y: 0.25,
            w: 0.5,
            h: 0.5,
            outline: [
              { x: 0.55, y: 0 },
              { x: 1, y: 0 },
              { x: 1, y: 1 },
              { x: 0, y: 1 },
              { x: 0, y: 0.55 },
            ],
          },
        ],
        campusModel: { frontPhoto: "data:image/png;base64," + photo },
      },
    }),
  );
  vi.stubEnv("OPENAI_API_KEY", "test-fixture");
  const fake = vi.fn(async (_url: string, options: RequestInit) => {
    const file = (options.body as FormData).get("image") as Blob;
    const stats = await sharp(Buffer.from(await file.arrayBuffer())).stats();
    expect(stats.channels[0].min).toBeLessThan(240);
    return Response.json({ data: [{ b64_json: output }] });
  });
  vi.stubGlobal("fetch", fake);
  try {
    const plan = {
      x: 0.25,
      y: 0.25,
      w: 0.5,
      h: 0.5,
      mood: 1,
      place: 0,
      items: [{ x: 0.5, y: 0.5, size: 0.35, kind: 0 }],
    };
    const res = await POST(
      new Request("http://localhost/api/florist", {
        method: "POST",
        body: JSON.stringify({
          plan,
          code: "TEST123",
          session: crypto.randomUUID(),
        }),
      }),
    );
    expect(res.status).toBe(200);
    expect(fake).toHaveBeenCalledOnce();
    const bytes = await sharp(Buffer.from(await res.arrayBuffer()))
      .removeAlpha()
      .raw()
      .toBuffer();
    let changedOutside = 0;
    for (let y = 0; y < 200; y++)
      for (let x = 0; x < 200; x++) {
        if (x >= 50 && y >= 50 && x < 150 && y < 150 && x + y >= 154) continue;
        const i = (200 * y + x) * 3;
        if (bytes[i] !== 255 || bytes[i + 1] !== 255 || bytes[i + 2] !== 255)
          changedOutside++;
      }
    expect(changedOutside).toBe(0);
    expect(bytes[(70 * 200 + 70) * 3 + 1]).toBe(255);
    const p = (100 * 200 + 100) * 3;
    expect(bytes[p + 1]).toBeGreaterThan(bytes[p]);
    expect(bytes[p + 1]).toBeLessThan(220);
  } finally {
    read.mockRestore();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});

it("uses the chosen courtyard scene of a new Bongsun class without a front photo and leaves its background intact", async () => {
  for (const key of [
    "VERCEL",
    "GARDENING_SUPABASE_URL",
    "GARDENING_SUPABASE_PUBLISHABLE_KEY",
    "GARDENING_STORAGE_TOKEN",
  ])
    vi.stubEnv(key, undefined);
  vi.stubEnv("OPENAI_API_KEY", "test-fixture");
  const request = (data: object) =>
    new Request("http://localhost/api/florist", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(data),
    });
  let code: string | undefined;
  try {
    const response = await classes.createSchoolClass(
      request({ campus: BONGSUN_CAMPUS, className: "뒤뜰" }),
    );
    const { project } = await response.json();
    code = project.classCode;
    expect(project.campusTour).toBe("bongsun-v1");
    expect(project.zones).toEqual(tourZones);
    const place = 5;
    const zone = tourZones[place];
    const points = zone.outline!;
    const center = points.reduce(
      (p, v) => ({
        ...p,
        x: p.x + v.x / points.length,
        y: p.y + v.y / points.length,
      }),
      { x: 0, y: 0 },
    );
    const item = { ...center, size: 0.12, kind: 2 };
    const session = crypto.randomUUID();
    const plan = { ...zone, place, mood: 1, items: [item] };
    const fake = vi.fn(async (_url: string, options: RequestInit) => {
      const form = options.body as FormData;
      expect(form.get("prompt")).toContain("ground-level");
      const red = await sharp({
        create: { width: 48, height: 48, channels: 3, background: "red" },
      })
        .png()
        .toBuffer();
      return Response.json({ data: [{ b64_json: red.toString("base64") }] });
    });
    vi.stubGlobal("fetch", fake);
    const invalid = await POST(
      request({ code, session, plan: { ...plan, items: [{ ...item, x: 0 }] } }),
    );
    expect(invalid.status).toBe(400);
    expect(fake).not.toHaveBeenCalled();
    const result = await POST(request({ code, session, plan }));
    expect(result.status).toBe(200);
    expect(fake).toHaveBeenCalledOnce();
    const before = await sharp("public" + sceneUrl(place))
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const after = await sharp(Buffer.from(await result.arrayBuffer()))
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const { width, height } = before.info;
    expect(after.info).toMatchObject({ width, height });
    const protectedRows = Math.floor(zone.y * height) * width * 3;
    expect(
      after.data
        .subarray(0, protectedRows)
        .equals(before.data.subarray(0, protectedRows)),
    ).toBe(true);
    const x = Math.floor(width * (zone.x + item.x * zone.w));
    const y = Math.floor(height * (zone.y + item.y * zone.h));
    const offset = (y * width + x) * 3;
    expect(after.data.subarray(offset, offset + 3)).not.toEqual(
      before.data.subarray(offset, offset + 3),
    );
    expect(after.data[offset + 1]).toBeGreaterThan(after.data[offset]);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    if (code)
      await rm("work/school-classes/" + code, { recursive: true, force: true });
  }
});

it("allows two previews per reserved zone and keeps one shared allowance in practice", async () => {
  for (const key of [
    "VERCEL",
    "GARDENING_SUPABASE_URL",
    "GARDENING_SUPABASE_PUBLISHABLE_KEY",
    "GARDENING_STORAGE_TOKEN",
  ]) vi.stubEnv(key, undefined);
  vi.stubEnv("OPENAI_API_KEY", "test-fixture");
  const request = (data: object) =>
    new Request("http://localhost/api/florist", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(data),
    });
  let code: string | undefined;
  try {
    const png = await sharp({
      create: { width: 830, height: 300, channels: 3, background: "white" },
    }).png().toBuffer();
    const frontPhoto = "data:image/png;base64," + png.toString("base64");
    const fake = vi.fn(async () =>
      Response.json({ data: [{ b64_json: png.toString("base64") }] }),
    );
    vi.stubGlobal("fetch", fake);
    const created = await classes.createSchoolClass(request({
      campus: { ...BONGSUN_CAMPUS, frontPhoto }, zones: defaults, className: "정원",
    }));
    expect(created.status).toBe(201);
    code = (await created.json()).project.classCode;
    const owner = "b".repeat(64);
    const reserved = await classes.gardenRoom(request({
      code, team: 0, nickname: "새싹", zones: [0, 1, 2], editKey: owner,
    }));
    expect(reserved.status).toBe(200);
    const session = crypto.randomUUID();
    const render = (place: number, editKey?: string) => POST(request({
      code, session, editKey,
      plan: {
        ...defaults[place], place, mood: 0,
        items: [{ kind: 2, x: 0.5, y: 0.5, size: 0.4 }],
      },
    }));
    expect((await render(3, owner)).status).toBe(403);
    expect((await render(0, "c".repeat(64))).status).toBe(403);
    expect(fake).not.toHaveBeenCalled();
    // A transient image-service failure does not consume a preview.
    fake.mockResolvedValueOnce(Response.json({}, { status: 503 }));
    expect((await render(0, owner)).status).toBe(503);
    expect((await render(0, owner)).status).toBe(200);
    expect((await render(0, owner)).status).toBe(200);
    expect((await render(0, owner)).status).toBe(429);
    expect((await render(1, owner)).status).toBe(200);
    expect((await render(2, owner)).status).toBe(200);
    expect((await render(0)).status).toBe(200);
    expect((await render(1)).status).toBe(200);
    expect((await render(2)).status).toBe(429);
    expect(fake).toHaveBeenCalledTimes(7);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    if (code)
      await rm("work/school-classes/" + code, { recursive: true, force: true });
  }
});

it("anchors enlarged trees over the F paving and only edits silhouettes and ground contact", async () => {
  const project = {
    status: "open",
    campusTour: "bongsun-v1",
    sharedClass: true,
    zones: tourZones,
  };
  const read = vi
    .spyOn(classes, "readSchoolClass")
    .mockImplementation(async () => Response.json({ project }));
  vi.stubEnv("OPENAI_API_KEY", "test-fixture");
  const output = await sharp({
    create: { width: 48, height: 48, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const fake = vi.fn(async (_url: string, options: RequestInit) => {
    const mask = (options.body as FormData).get("mask") as Blob;
    const alpha = await sharp(Buffer.from(await mask.arrayBuffer()))
      .extractChannel("alpha")
      .raw()
      .toBuffer();
    const at = (x: number, y: number) =>
      alpha[
        Math.floor(((366 + y * 941) * 1024) / 1672) * 1024 +
          Math.floor(x * 1024)
      ];
    expect(at(0.89, 0.81)).toBeLessThan(10);
    expect(at(0.5, 0.81)).toBe(255);
    return Response.json({ data: [{ b64_json: output.toString("base64") }] });
  });
  vi.stubGlobal("fetch", fake);
  const session = crypto.randomUUID();
  const tree = { x: 0.89, y: 0.81, kind: 0, size: 0.6 };
  const submit = (items: (typeof tree)[]) =>
    POST(
      new Request("http://localhost/api/florist", {
        method: "POST",
        body: JSON.stringify({
          session,
          code: "PAVERS",
          plan: { place: 5, x: 0, y: 0, w: 1, h: 1, mood: 0, items },
        }),
      }),
    );
  try {
    expect((await submit([{ ...tree, y: 0.25 }])).status).toBe(400);
    expect((await submit([{ ...tree, x: 1.001 }])).status).toBe(400);
    expect(fake).not.toHaveBeenCalled();
    const result = await submit([
      tree,
      { x: 0.01, y: 0.99, kind: 2, size: 0.55 },
    ]);
    expect(result.status).toBe(200);
    const before = await sharp("public" + sceneUrl(5))
      .removeAlpha()
      .raw()
      .toBuffer();
    const { info, data } = await sharp(Buffer.from(await result.arrayBuffer()))
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const pixel = (x: number, y: number, buf = data) => {
      const offset =
        3 *
        (Math.floor(y * info.height) * info.width + Math.floor(x * info.width));
      return [...buf.subarray(offset, offset + 3)];
    };
    for (const [x, y] of [
      [0.89, 0.81],
      [0.01, 0.99],
    ]) {
      expect(pixel(x, y)).not.toEqual(pixel(x, y, before));
      expect(pixel(x, y)).not.toEqual([255, 0, 0]);
    }
    // Tall foliage must survive above the old fixed bed and across the image edge.
    expect(pixel(0.89, 0.39)).not.toEqual(pixel(0.89, 0.39, before));
    expect(pixel(0.89, 0.39)[1]).toBeGreaterThan(pixel(0.89, 0.39)[0]);
    for (const [x, y] of [
      [0.5, 0.81],
      [0.1, 0.3],
      [0.95, 0.85],
      [0.89, 0.93],
      [0.78, 0.8],
    ]) {
      expect(pixel(x, y)).toEqual(pixel(x, y, before));
    }
    const smaller = await submit([{ ...tree, size: 0.12 }]);
    expect(smaller.status).toBe(200);
    const small = await sharp(Buffer.from(await smaller.arrayBuffer()))
      .removeAlpha()
      .raw()
      .toBuffer();
    expect(pixel(0.89, 0.81, small)).not.toEqual(pixel(0.89, 0.81, before));
    expect(pixel(0.89, 0.81, small)).not.toEqual([255, 0, 0]);
    expect(pixel(0.89, 0.39, small)).toEqual(pixel(0.89, 0.39, before));
    expect(fake).toHaveBeenCalledTimes(2);
  } finally {
    read.mockRestore();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});

it("renders long gravel strokes with all dabs under plants and limits actual request bytes", async () => {
  const project = {
    status: "open",
    campusTour: "bongsun-v1",
    sharedClass: true,
    zones: tourZones,
  };
  const read = vi
    .spyOn(classes, "readSchoolClass")
    .mockImplementation(async () => Response.json({ project }));
  vi.stubEnv("OPENAI_API_KEY", "test-fixture");
  const red = await sharp({
    create: { width: 48, height: 48, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const fake = vi.fn(async (_url: string, options: RequestInit) => {
    const form = options.body as FormData;
    const prompt = String(form.get("prompt"));
    expect(prompt).toContain("gravel");
    expect(prompt).toContain("shade tree");
    expect(prompt.length).toBeLessThan(1800);
    return Response.json({ data: [{ b64_json: red.toString("base64") }] });
  });
  vi.stubGlobal("fetch", fake);
  const items = [
    { x: 0.89, y: 0.81, kind: 0, size: 0.2 },
    ...Array.from({ length: 5_000 }, (_, i) => ({
      x: 0.26 + (0.63 * i) / 4_999,
      y: 0.81,
      kind: 18,
      size: 0.1,
      stroke: 1,
    })),
  ];
  const payload = {
    code: "GRAVEL",
    session: crypto.randomUUID(),
    plan: { place: 5, x: 0, y: 0, w: 1, h: 1, mood: 1, items },
  };
  const request = (body: string) =>
    new Request("http://localhost/api/florist", { method: "POST", body });
  try {
    const oversized = JSON.stringify({
      ...payload,
      padding: "가".repeat(1_500_000),
    });
    expect(oversized.length).toBeLessThan(classes.gardenBodyLimit);
    expect(Buffer.byteLength(oversized)).toBeGreaterThan(classes.gardenBodyLimit);
    expect((await POST(request(oversized))).status).toBe(413);
    expect(read).not.toHaveBeenCalled();
    const body = JSON.stringify(payload);
    expect(body.length).toBeGreaterThan(256_000);
    const result = await POST(request(body));
    expect(result.status).toBe(200);
    expect(fake).toHaveBeenCalledOnce();
    const { data, info } = await sharp(Buffer.from(await result.arrayBuffer()))
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    // Check the beginning and the end, across the batch boundary, and a clear row.
    const before = await sharp("public" + sceneUrl(5))
      .removeAlpha()
      .raw()
      .toBuffer();
    const at = (x: number, y: number, source = data) => {
      const i =
        (Math.floor(y * info.height) * info.width +
          Math.floor(x * info.width)) *
        3;
      return [...source.subarray(i, i + 3)];
    };
    for (const x of [0.3, 0.86]) {
      expect(at(x, 0.81)).not.toEqual(at(x, 0.81, before));
      expect(at(x, 0.81)).not.toEqual([255, 0, 0]);
    }
    expect(at(0.3, 0.72)).toEqual(at(0.3, 0.72, before));
  } finally {
    read.mockRestore();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
}, 15_000);

it("rotates trees clockwise around their bases in both the edit mask and final composite", async () => {
  const project = {
    status: "open",
    campusTour: "bongsun-v1",
    sharedClass: true,
    zones: tourZones,
  };
  const read = vi
    .spyOn(classes, "readSchoolClass")
    .mockImplementation(async () => Response.json({ project }));
  vi.stubEnv("OPENAI_API_KEY", "test-fixture");
  const red = await sharp({
    create: { width: 48, height: 48, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const {
    data: before,
    info: { width, height },
  } = await sharp("public" + sceneUrl(5))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const projectPlan = (rotation: number) =>
    POST(
      new Request("http://localhost/api/florist", {
        method: "POST",
        body: JSON.stringify({
          code: "ROTATE",
          session: crypto.randomUUID(),
          plan: {
            x: 0,
            y: 0,
            w: 1,
            h: 1,
            place: 5,
            mood: 0,
            items: [
              { kind: 0, x: 0.28, y: 0.87, size: 0.4, rotation },
              { kind: 0, x: 0.69, y: 0.87, size: 0.4, rotation: 315 },
            ],
          },
        }),
      }),
    );
  const fake = vi.fn<(url: string, options: RequestInit) => Promise<Response>>(
    async () => Response.json({ data: [{ b64_json: red.toString("base64") }] }),
  );
  vi.stubGlobal("fetch", fake);
  try {
    for (const angle of [-0.01, 360.01])
      expect((await projectPlan(angle)).status).toBe(400);
    expect(read).not.toHaveBeenCalled();
    const response = await projectPlan(90);
    expect(response.status).toBe(200);
    expect(fake).toHaveBeenCalledOnce();
    const form = fake.mock.calls[0][1].body as FormData;
    const mask = await sharp(
      Buffer.from(await (form.get("mask") as Blob).arrayBuffer()),
    )
      .extractChannel("alpha")
      .raw()
      .toBuffer();
    const after = await sharp(Buffer.from(await response.arrayBuffer()))
      .removeAlpha()
      .raw()
      .toBuffer();
    const pixel = (x: number, y: number) => {
      const i = (Math.floor(y) * width + Math.floor(x)) * 3;
      const row = Math.floor(
        ((Math.round((width - height) / 2) + y) * 1024) / width,
      );
      return {
        alpha: mask[row * 1024 + Math.floor((x * 1024) / width)],
        changed: !before.subarray(i, i + 3).equals(after.subarray(i, i + 3)),
      };
    };
    const y = 0.87 * height;
    const trunk = 0.2 * 0.4 * (0.45 + 0.45 * 0.87) * height;
    // Verify both trunks at a fixed distance along the axis, plus empty
    // space above each original upright position. Both trees use one asset.
    for (const [x, dx, dy] of [
      [0.28 * width, trunk, 0],
      [0.69 * width, -trunk / Math.SQRT2, -trunk / Math.SQRT2],
    ]) {
      expect(pixel(x, y)).toEqual({ alpha: 0, changed: true });
      expect(pixel(x + dx, y + dy)).toEqual({ alpha: 0, changed: true });
      expect(pixel(x, y - trunk * 4)).toEqual({ alpha: 255, changed: false });
    }
  } finally {
    read.mockRestore();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});

it("takes local light from the AI guide without replacing texture or extending coverage", async () => {
  const width = 140,
    height = 64;
  const pixels = width * height;
  const coverage = Buffer.alloc(pixels);
  const rgb = Buffer.alloc(pixels * 3);
  const guide = Buffer.alloc(pixels * 3);
  for (let k = 0; k < pixels; k++) {
    const x = k % width;
    coverage[k] = x < 5 ? 0 : 255;
    for (let c = 0; c < 3; c++) {
      rgb[k * 3 + c] = x % 2 === 0 ? 100 : 150;
      guide[k * 3 + c] = x < 50 ? 155 : x < 95 ? 95 : c === 0 ? 255 : 0;
    }
  }
  const result = await sharp(
    await applyGardenLighting({ width, height, coverage, rgb }, guide),
  )
    .raw()
    .toBuffer();
  const at = (x: number) => result[(width * 30 + x) * 3];
  expect(at(2)).toBe(100);
  expect(at(28)).toBeGreaterThan(110);
  expect(at(29) - at(28)).toBeGreaterThan(40);
  expect(at(76)).toBeLessThan(90);
  expect(at(118)).toBe(100);
  expect(at(119)).toBe(150);
});

it("keeps both C pines and fine gravel in place even if the guide removes the entire garden", async () => {
  const project = {
    status: "open",
    campusTour: "bongsun-v1",
    sharedClass: true,
    zones: tourZones,
  };
  const read = vi
    .spyOn(classes, "readSchoolClass")
    .mockImplementation(async () => Response.json({ project }));
  vi.stubEnv("OPENAI_API_KEY", "fixture");
  try {
    const place = 2;
    const source = "public" + sceneUrl(place);
    const {
      data: before,
      info: { width, height },
    } = await sharp(source)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const blank = await sharp(source)
      .extend({
        top: Math.round((width - height) / 2),
        bottom: Math.floor((width - height) / 2),
        extendWith: "copy",
      })
      .resize({ width })
      .png()
      .toBuffer();
    const pins = [0.45, 0.51].map((u) => ({
      ...bedToPhoto(place, { x: 0.95, y: 1 - u })!,
      kind: 10,
      size: 0.38,
    }));
    const path = Array.from({ length: 16 }, (_, i) => ({
      ...bedToPhoto(place, { x: 0.91, y: 0.39 - i * 0.019 })!,
      kind: 18,
      stroke: 1,
      size: 0.13,
    }));
    const fake = vi.fn(async (_url: string, init: RequestInit) => {
      const prompt = String((init.body as FormData).get("prompt"));
      expect(prompt).toContain("2 × Korean pine tree");
      expect(prompt).toContain("fine gravel");
      return Response.json({ data: [{ b64_json: blank.toString("base64") }] });
    });
    vi.stubGlobal("fetch", fake);
    const res = await POST(
      new Request("http://localhost/api/florist", {
        method: "POST",
        body: JSON.stringify({
          code: "SCHOOLC",
          session: crypto.randomUUID(),
          plan: {
            x: 0,
            y: 0,
            w: 1,
            h: 1,
            mood: 0,
            place,
            items: [...pins, ...path],
          },
        }),
      }),
    );
    expect(res.status).toBe(200);
    expect(fake).toHaveBeenCalledOnce();
    const after = await sharp(Buffer.from(await res.arrayBuffer()))
      .removeAlpha()
      .raw()
      .toBuffer();
    const changed = (x: number, y: number) => {
      const i = (Math.floor(y * height) * width + Math.floor(x * width)) * 3;
      return [0, 1, 2].reduce(
        (total, c) => total + Math.abs(after[i + c] - before[i + c]),
        0,
      );
    };
    for (const p of pins) {
      expect(p.y).toBeLessThan(0.94);
      expect(changed(p.x, p.y)).toBeGreaterThan(10);
      const trunk = Array.from({ length: 23 }, (_, i) =>
        changed(p.x + (i - 11) / width, p.y - 0.073),
      );
      expect(Math.max(...trunk)).toBeGreaterThan(45);
    }
    expect(changed((pins[0].x + pins[1].x) / 2, pins[0].y - 0.075)).toBe(0);
    for (const p of path) {
      expect(changed(p.x, p.y)).toBeGreaterThan(10);
      expect(changed(p.x, p.y + 0.07)).toBe(0);
    }
    expect(changed(0.46, 0.985)).toBe(0);
  } finally {
    read.mockRestore();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
