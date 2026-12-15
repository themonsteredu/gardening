import { expect, it, vi } from "vitest";
import sharp from "sharp";
import { POST } from "@/app/api/florist/route";
import { readSchoolClass } from "@/lib/school-class-server";
vi.mock("@/lib/school-class-server", () => ({ readSchoolClass: vi.fn() }));
it("sends a decorated crop and pastes the generated image only inside the student's area", async () => {
  const make = (background: string) =>
    sharp({ create: { width: 200, height: 200, channels: 3, background } })
      .png()
      .toBuffer();
  const photo = (await make("white")).toString("base64");
  const output = (await make("red")).toString("base64");
  vi.mocked(readSchoolClass).mockResolvedValue(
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
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
