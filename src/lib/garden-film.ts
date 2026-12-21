import {
  BufferTarget,
  canEncodeVideo,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  WebMOutputFormat,
} from "mediabunny";
import { groundAsset } from "./campus-tour";
import { drawBoseongFallback } from "./boseong-orbit-fallback";
import { drawCampusFallback } from "./garden-orbit-fallback";
import { mapGarden } from "./garden-orbit";
import { filmCamera } from "./garden-film-camera";
import {
  filmRate,
  filmShots,
  shotProgress,
  type GardenFilmProps,
  type Shot,
} from "./garden-film-script";
import { loadCampusPhotos } from "./garden-photo-view";

type Surface = {
  draw(place: number, progress: number, before: boolean): void;
  dispose(): void;
};

async function makeSurface(
  canvas: HTMLCanvasElement,
  options: GardenFilmProps,
  signal: AbortSignal,
): Promise<Surface> {
  const { rig, plans, campus, zones } = options;
  if (campus) {
    const { createSurveyFilm } = await import("./survey-film");
    return createSurveyFilm(canvas, campus, zones, plans, signal);
  }
  const objects = plans.flatMap(rig?.map ?? mapGarden);
  const images = new Map<number, HTMLImageElement>();
  const [photos] = await Promise.all([
    loadCampusPhotos(!!rig),
    Promise.all(
      [...new Set(objects.map((p) => p.kind))].map(async (kind) => {
        const image = new Image();
        image.src = groundAsset(kind);
        await image.decode();
        images.set(kind, image);
      }),
    ),
  ]);
  signal.throwIfAborted();
  if (!photos.has(rig ? "a" : "front"))
    throw Error("학교 전경을 불러오지 못했어요. 사진을 확인해 주세요.");
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  if (!gl) {
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw Error("영상 화면을 준비하지 못했어요.");
    const draw = rig ? drawBoseongFallback : drawCampusFallback;
    return {
      draw(place, t, before) {
        const view = filmCamera(
          rig,
          canvas.width,
          canvas.height,
          place,
          t,
          false,
        );
        draw(ctx, view, before ? [] : objects, images, undefined, photos);
      },
      dispose() {
        images.clear();
      },
    };
  }
  const release = () => gl.getExtension("WEBGL_lose_context")?.loseContext();
  try {
    const { createOrbitRenderer } = await import("./garden-webgl");
    signal.throwIfAborted();
    const renderer = createOrbitRenderer(canvas, gl, photos, !!rig);
    let hidden: boolean | undefined;
    return {
      draw(place, t, before) {
        if (gl.isContextLost())
          throw Error(
            "3D 화면이 중단됐어요. 다른 3D 창을 닫고 다시 시도해 주세요.",
          );
        if (before !== hidden) {
          renderer.setGarden(before ? [] : objects, images);
          hidden = before;
        }
        renderer.draw(filmCamera(rig, canvas.width, canvas.height, place, t));
      },
      dispose() {
        renderer.dispose();
        release();
      },
    };
  } catch (error) {
    release();
    throw error;
  }
}

// Render only the artwork and its caption. No browser tab, microphone,
// student names, classroom codes or other on-screen controls enter the file.
function caption(
  ctx: CanvasRenderingContext2D,
  options: GardenFilmProps,
  shot: Shot,
  frame: number,
) {
  const { school, team } = options;
  const { width: w, height: h } = ctx.canvas;
  ctx.save();
  ctx.scale(w / 1280, h / 720);
  const font = (n: number, weight = 650) => {
    ctx.font =
      weight +
      " " +
      n +
      'px "S-Core Dream","Pretendard","Malgun Gothic",sans-serif';
  };
  ctx.textBaseline = "middle";
  const heading = shot.place < 0;
  const label =
    shot.place === -2
      ? school
      : shot.place === -1
        ? team === undefined
          ? school
          : school + "   /   " + (team + 1) + "모둠"
        : shot.before
          ? "꾸미기 전"
          : "꾸민 후";
  const fade = ctx.createLinearGradient(0, heading ? 475 : 560, 0, 720);
  fade.addColorStop(0, "#091f1a00");
  fade.addColorStop(1, "#081b18e8");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 465, 1280, 255);
  if (heading) {
    ctx.fillStyle = "#deefd0";
    font(24, 600);
    ctx.fillText(label, 53, 569, 1150);
    ctx.fillStyle = "#fff";
    font(48, 750);
    ctx.fillText(shot.title, 51, 632, 1160);
  } else {
    ctx.fillStyle = shot.before ? "#fff6df" : "#d7f2cf";
    ctx.beginPath();
    ctx.roundRect(47, 614, 152, 54, 14);
    ctx.fill();
    ctx.fillStyle = "#103829";
    font(24, 700);
    ctx.textAlign = "center";
    ctx.fillText(label, 123, 640, 142);
    ctx.fillStyle = "#fff";
    ctx.textAlign = "left";
    font(32, 700);
    ctx.fillText(shot.title, 219, 640, 1000);
  }
  // Hold a common view for the change, then start moving. Fade only at the end.
  if (shot.place === -1 && shot.frames - frame <= 12) {
    ctx.fillStyle =
      "rgba(8,27,23," + (1 - (shot.frames - frame - 1) / 12) + ")";
    ctx.fillRect(0, 0, 1280, 720);
  }
  ctx.restore();
}

type Reporting = (done: number, label: string) => void;

export async function renderGardenFilm(
  canvas: HTMLCanvasElement,
  options: GardenFilmProps,
  signal: AbortSignal,
  report: Reporting,
) {
  const shots = filmShots(options);
  const total = shots.reduce((n, s) => n + s.frames, 0);
  if (!total) throw Error("정원에 식물을 먼저 심어 주세요.");
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw Error("영상 화면을 준비하지 못했어요.");
  const { width, height } = canvas;
  const settings = { width, height, frameRate: filmRate, bitrate: 5_500_000 };
  const codec = (await canEncodeVideo("avc", settings))
    ? "avc"
    : (await canEncodeVideo("vp9", settings))
      ? "vp9"
      : (await canEncodeVideo("vp8", settings))
        ? "vp8"
        : null;
  if (!codec)
    throw Error(
      "이 브라우저에서는 영상을 저장할 수 없어요. 최신 Chrome이나 Edge로 열어 주세요.",
    );
  signal.throwIfAborted();
  const format =
    codec === "avc"
      ? new Mp4OutputFormat({ fastStart: "in-memory" })
      : new WebMOutputFormat();
  const output = new Output({ format, target: new BufferTarget() });
  const source = new CanvasSource(canvas, {
    codec,
    bitrate: settings.bitrate,
    keyFrameInterval: 2,
  });
  output.addVideoTrack(source, { frameRate: filmRate });
  const scene = document.createElement("canvas");
  scene.width = width;
  scene.height = height;
  const surface = await makeSurface(scene, options, signal);
  try {
    signal.throwIfAborted();
    await output.start();
    let index = 0,
      last = 0;
    for (const shot of shots) {
      for (let i = 0; i < shot.frames; i++, index++) {
        signal.throwIfAborted();
        // Freeze identical comparison frames without redrawing the WebGL scene.
        // Copy immediately after rendering, before WebGL clears its buffer.
        if (!i || i > shot.hold) {
          surface.draw(shot.place, shotProgress(shot, i), shot.before);
          ctx.drawImage(scene, 0, 0);
          caption(ctx, options, shot, i);
        }
        await source.add(index / filmRate, 1 / filmRate, { keyFrame: i === 0 });
        if (i === 0 || performance.now() - last > 100) {
          report(Math.floor((99 * (index + 1)) / total), shot.title);
          await new Promise((resolve) => setTimeout(resolve, 0));
          last = performance.now();
        }
      }
    }
    signal.throwIfAborted();
    report(99, "파일 저장 준비 중");
    await output.finalize();
    const bytes = output.target.buffer;
    if (!bytes?.byteLength)
      throw Error("영상 파일이 비어 있어요. 다시 시도해 주세요.");
    return {
      blob: new Blob([bytes], { type: format.mimeType }),
      extension: format.fileExtension,
    };
  } finally {
    surface.dispose();
    scene.width = scene.height = 0;
    if (output.state === "started") await output.cancel().catch(() => {});
  }
}
