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
    expect(bytes[1]).toBeGreaterThan(240);
    expect(bytes[(100 * 200 + 100) * 3 + 1]).toBeLessThan(20);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
