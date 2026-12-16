"use client";

import { useLayoutEffect, useRef } from "react";
import { isGardenScene } from "@/lib/scene-packs";
import type { CampusModel } from "@/lib/campus-model";
import { groundAnchor, groundAsset } from "@/lib/campus-tour";
import {
  isGravel,
  isTree,
  type Plan,
  type Point,
  type Zone,
} from "@/lib/florist";
import type { SurveyView } from "@/lib/survey-orbit";

// Keep cut-outs upright at oblique angles and use a canopy from above.
function sprite(kind: number, high: boolean) {
  const top: Record<number, string> = {
    1: "cherry-tree",
    2: "hydrangea",
    3: "lavender",
    4: "marigold",
    8: "maple-tree",
    10: "korean-pine",
  };
  return high && top[kind]
    ? "/assets/photoreal/" + top[kind] + "-top.webp"
    : groundAsset(kind);
}
export function surveyMarks(view: SurveyView, zones: Zone[], plans: Plan[]) {
  return plans
    .flatMap((plan) => {
      const zone = zones[plan.place];
      if (!zone) return [];
      return plan.items.map((item, index) => {
        const { x, y } = view.locate(zone, item);
        const gravel = isGravel(item.kind);
        const top = view.pitch >= 68;
        const flat = top || gravel;
        const anchor = flat ? 0.5 : groundAnchor(item.kind);
        const size = view.span(zone) * item.size;
        return {
          x,
          y,
          size,
          anchor,
          flat,
          index,
          plan,
          gravel,
          item,
          src: sprite(item.kind, top),
        };
      });
    })
    .sort((a, b) => Number(b.gravel) - Number(a.gravel) || a.y - b.y);
}
type Mark = ReturnType<typeof surveyMarks>[number];
export function hitMark(
  marks: Mark[],
  pt: Point,
  place: number,
  gravel: boolean,
  margin: number,
) {
  for (let i = marks.length - 1; i >= 0; i--) {
    const m = marks[i];
    if (m.plan.place !== place || m.gravel !== gravel) continue;
    if (
      Math.abs(pt.x - m.x) <= Math.max(margin, 0.42 * m.size) &&
      pt.y >= m.y - Math.max(margin, m.anchor * m.size) &&
      pt.y <= m.y + Math.max(margin, (1 - m.anchor) * m.size)
    )
      return m;
  }
}

const soil = "/assets/photoreal/bare-soil-texture.png";
type Props = {
  view: SurveyView;
  campus: CampusModel;
  zones: Zone[];
  photo?: HTMLImageElement;
  marks: Mark[];
};

export function SurveySurface({ photo, campus, zones, view, marks }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const cache = useRef(new Map<string, HTMLImageElement>());
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !view.w || !view.h) return;
    const assets = cache.current;
    let frame = 0;
    const draw = () => {
      frame = 0;
      ctx.clearRect(0, 0, view.w, view.h);
      drawCampus(ctx, view, campus, zones, photo, assets.get(soil));
      for (const mark of marks)
        drawPlant(ctx, view, mark, assets.get(mark.src));
    };
    const redraw = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const pending: HTMLImageElement[] = [];
    for (const src of new Set([soil, ...marks.map((m) => m.src)])) {
      let img = assets.get(src);
      if (!img) {
        img = new Image();
        img.src = src;
        assets.set(src, img);
      }
      if (!img.complete) {
        img.addEventListener("load", redraw);
        pending.push(img);
      }
    }
    draw();
    return () => {
      if (frame) cancelAnimationFrame(frame);
      for (const img of pending) img.removeEventListener("load", redraw);
    };
  }, [view, photo, campus, zones, marks]);
  return (
    <canvas
      aria-hidden="true"
      data-loaded={Boolean(photo)}
      width={view.w}
      height={view.h}
      ref={canvas}
    />
  );
}

function drawCampus(
  ctx: CanvasRenderingContext2D,
  v: SurveyView,
  campus: CampusModel,
  zones: Zone[],
  photo?: HTMLImageElement,
  dirt?: HTMLImageElement,
) {
  const {
    project,
    groundLine: g,
    height,
    aspect,
    depth,
    scale,
    c,
    s,
    tilt,
    rise,
  } = v;
  const origin = project(0, g);
  const garden = isGardenScene(photo?.getAttribute("src") ?? undefined);
  // Front elevation and ground meet at the same projected line. In reverse
  // view cut away the building, so it can never obscure the planting area.
  if (g > 0 && c > 0.001 && photo) {
    ctx.save();
    ctx.translate(origin.x, origin.y);
    ctx.transform(
      c * aspect * scale,
      -s * aspect * scale * tilt,
      0,
      height * rise * scale,
      0,
      0,
    );
    ctx.drawImage(
      photo,
      0,
      0,
      photo.naturalWidth,
      photo.naturalHeight * g,
      0,
      -1,
      1,
      1,
    );
    ctx.restore();
  }
  // The facade photo has no side pixels. Expose a narrow estimated end
  // elevation using only this school's observed colours and floor count.
  if (!garden && v.sideDepth > 0.001 && v.sideHeight > 0.001) {
    const corner = project(s > 0 ? 0 : 1, g);
    ctx.save();
    ctx.translate(corner.x, corner.y);
    ctx.transform(
      s * v.sideDepth * scale,
      c * v.sideDepth * tilt * scale,
      0,
      v.sideHeight * rise * scale,
      0,
      0,
    );
    ctx.fillStyle = campus.wallColor;
    ctx.fillRect(-1, -1, 1, 1);
    ctx.fillStyle = campus.roofColor;
    ctx.fillRect(-1, -1, 1, 0.035);
    for (let i = 0; i < campus.floors; i++) {
      const y = -(i + 1) / campus.floors;
      ctx.fillStyle = "#f1eee4";
      ctx.fillRect(-0.76, y + 0.22 / campus.floors, 0.52, 0.43 / campus.floors);
      ctx.fillStyle = "#57717b";
      for (const x of [-0.73, -0.49])
        ctx.fillRect(x, y + 0.25 / campus.floors, 0.22, 0.37 / campus.floors);
    }
    const shade = ctx.createLinearGradient(-1, 0, 0, 0);
    shade.addColorStop(0, "#222d3052");
    shade.addColorStop(1, "#3328151d");
    ctx.fillStyle = shade;
    ctx.fillRect(-1, -1, 1, 1);
    ctx.restore();
  }
  const d = depth * (1 - g);
  ctx.save();
  ctx.translate(origin.x, origin.y);
  ctx.transform(
    c * aspect * scale,
    -s * aspect * scale * tilt,
    s * d * scale,
    c * d * scale * tilt,
    0,
    0,
  );
  ctx.fillStyle = "#e2dec8";
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 7;
  ctx.shadowColor = "rgba(29,52,36,.29)";
  ctx.fillRect(0, 0, 1, 1);
  ctx.shadowColor = "transparent";
  if (photo)
    ctx.drawImage(
      photo,
      0,
      photo.naturalHeight * g,
      photo.naturalWidth,
      photo.naturalHeight * (1 - g),
      0,
      0,
      1,
      1,
    );
  else {
    ctx.fillStyle = campus.wallColor;
    ctx.fillRect(0, 0, 1, 0.02);
  }
  if (!garden && c < 0) {
    ctx.fillStyle = campus.roofColor;
    ctx.fillRect(0, -0.056, 1, 0.056);
    ctx.fillStyle = "#ffffffab";
    ctx.fillRect(0, -0.006, 1, 0.006);
  }
  // The generated scene already contains the prepared soil with sun and shade.
  // Do not paint an opaque replacement texture or a curb over the photograph.
  if (garden) {
    ctx.restore();
    return;
  }
  for (const z of zones) {
    if (!z.outline?.length) continue;
    ctx.save();
    ctx.translate(z.x, (z.y - g) / (1 - g));
    ctx.scale(z.w, z.h / (1 - g));
    ctx.beginPath();
    for (const p of z.outline) ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.fillStyle = "#8e6b4e";
    ctx.lineWidth = 0.024;
    ctx.strokeStyle = "#f7f1dc";
    ctx.stroke();
    ctx.fill();
    ctx.clip();
    if (dirt?.naturalWidth) ctx.drawImage(dirt, 0, 0, 1, 1);
    const gradient = ctx.createLinearGradient(0, 0, 0, 1);
    gradient.addColorStop(0, "#281c0c5c");
    gradient.addColorStop(0.4, "#46311b12");
    gradient.addColorStop(1, "#b68b501f");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1, 1);
    ctx.restore();
  }
  ctx.restore();
}

function drawPlant(
  ctx: CanvasRenderingContext2D,
  v: SurveyView,
  m: Mark,
  img?: HTMLImageElement,
) {
  if (
    !img?.naturalWidth ||
    m.size < 0.1 ||
    m.x < -m.size ||
    m.x > v.w + m.size ||
    m.y < -m.size ||
    m.y > v.h + m.size
  )
    return;
  const rotation = ((m.item.rotation ?? 0) * Math.PI) / 180;
  ctx.save();
  ctx.translate(m.x, m.y);
  if (!m.gravel) {
    ctx.save();
    ctx.scale(
      m.size * 0.46,
      m.size * v.tilt * (isTree(m.item.kind) ? 0.15 : 0.24),
    );
    const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    shade.addColorStop(0, "#1b120ada");
    shade.addColorStop(1, "#1b120a00");
    ctx.fillStyle = shade;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  if (m.flat) {
    ctx.scale(1, v.tilt);
    ctx.rotate(rotation - (v.angle * Math.PI) / 180);
  } else {
    // Rotate around the vertical trunk without making trees tip over.
    const facing = Math.cos(rotation);
    ctx.scale(facing < 0 ? -0.74 + 0.26 * facing : 0.74 + 0.26 * facing, 1);
  }
  ctx.drawImage(img, -m.size / 2, -m.size * m.anchor, m.size, m.size);
  ctx.restore();
}
