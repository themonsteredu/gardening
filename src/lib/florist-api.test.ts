import { expect, it, vi } from "vitest";
import sharp from "sharp";
import { POST } from "@/app/api/florist/route";
import { rm } from "node:fs/promises";
import * as classes from "@/lib/school-class-server";
import { sceneUrl, tourZones } from "@/lib/campus-tour";
import { BONGSUN_CAMPUS } from "@/lib/campus-model";
it("sends a decorated crop and pastes the generated image only inside the student's area", async () => {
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
    expect(bytes[(100 * 200 + 100) * 3 + 1]).toBeLessThan(20);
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
    expect([...after.data.subarray(offset, offset + 3)]).toEqual([255, 0, 0]);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    if (code)
      await rm("work/school-classes/" + code, { recursive: true, force: true });
  }
});
