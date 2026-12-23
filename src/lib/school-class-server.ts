import { classCodePattern, generateClassCode } from "./class-code";
import { filmReview, reviewTeams } from "./team-review";
import {isGardenScene} from "./scene-packs";
import {zonePhoto} from "./school-layout";
import {design,fits,quota,type Plan,type Seat} from "./florist";
import { isGroundPlan, onGround, tourZones } from "./campus-tour";
import {z} from "zod";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import { ZodError } from "zod";
import type { LandscapeGalleryEntry, SchoolProject } from "@/domain/models";
import { DEMO_MINI_GARDEN_KIT } from "@/data/demo-mini-garden";
import { runLocalSchoolCommand } from "./school-class-dev-store";
import { parseClassCreation, parseWorkSubmission } from "./school-class-validation";

type Command = "create" | "get" | "list" | "submit";
interface CommandResult {
  status: number;
  project?: SchoolProject;
  entries?: LandscapeGalleryEntry[];
}

class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

function localDevelopment() {
  return !process.env.VERCEL && (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test");
}

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export function classError(error: unknown) {
  if (error instanceof HttpError) return reply({ error: error.message }, error.status);
  if (error instanceof ZodError) return reply({ error: "입력한 수업 정보와 작품을 확인해 주세요." }, 400);
  return reply({ error: "수업 저장소에 연결하지 못했어요. 잠시 후 다시 시도해 주세요." }, 503);
}

async function readBody(request: Request, limit: number) {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    throw new HttpError(415, "JSON 형식의 요청이 필요해요.");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "수업 정보가 비어 있어요.");
  let size = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new HttpError(413, "첨부한 사진이나 작품이 너무 커요.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown; }
  catch { throw new HttpError(400, "요청을 읽지 못했어요."); }
}

// A whole class can share the same network. Count distinct short codes,
// not students or room refreshes. This guard is local to each server instance.
const shortLookups = new Map<string, { expires: number; codes: Set<string> }>();
function classCode(raw: string, request?: Request) {
  const code = raw.toUpperCase();
  if (!classCodePattern.test(code)) throw new HttpError(404, "수업을 찾을 수 없어요.");
  if (code.length === 4 && request) {
    const source = request.headers.get("x-vercel-forwarded-for") ?? request.headers.get("x-forwarded-for");
    if (source) {
      const key = hash(source.split(",")[0].trim());
      const now = Date.now();
      let window = shortLookups.get(key);
      if (!window || window.expires <= now) {
        if (shortLookups.size >= 4096) {
          const oldest = shortLookups.keys().next().value;
          if (oldest) shortLookups.delete(oldest);
        }
        window = { expires: now + 60_000, codes: new Set() };
        shortLookups.set(key, window);
      }
      if (!window.codes.has(code) && window.codes.size >= 15)
        throw new HttpError(429, "수업 코드를 여러 번 입력했어요. 잠시 후 다시 시도해 주세요.");
      window.codes.add(code);
    }
  }
  return code;
}

async function execute(command: Command, code: string, payload: Record<string, unknown> = {}): Promise<CommandResult> {
  const host = process.env.GARDENING_SUPABASE_URL;
  const key = process.env.GARDENING_SUPABASE_PUBLISHABLE_KEY;
  const token = process.env.GARDENING_STORAGE_TOKEN;
  if (!host && !key && !token && localDevelopment()) return runLocalSchoolCommand(command, code, payload);
  if (!host || !key || !token) throw new Error("Shared class storage is not configured");
  // The existing RPC and foreign keys use a 6–10 character identifier.
  // Zero was never issued in the old alphabet. Only the storage adapter
  // sees this namespace. Room membership, AI quotas and QR links use digits.
  const storageCode = code.length === 4 ? "0G" + code : code;
  const data = command === "create" && storageCode !== code
    ? { ...payload, project: { ...(payload.project as SchoolProject), classCode: storageCode } }
    : payload;
  const response = await fetch(new URL("/rest/v1/rpc/gardening_class_command", host), {
    method: "POST",
    cache: "no-store",
    headers: { apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify({ p_token: token, p_operation: command, p_code: storageCode, p_payload: data }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error("Shared class storage failed");
  const result = await response.json() as CommandResult;
  if (result.project) {
    if (result.project.classCode !== storageCode) throw new Error("Mismatched class");
    result.project.classCode = code;
  }
  return result;
}

function verify(result: CommandResult) {
  if (result.status >= 200 && result.status < 300) return;
  if (result.status === 404) throw new HttpError(404, "수업을 찾을 수 없어요.");
  if (result.status === 403) throw new HttpError(403, "처음 제출한 기기에서 내 작품을 수정할 수 있어요.");
  if (result.status === 400) throw new HttpError(400, "이 반의 작품인지 확인해 주세요.");
  throw new Error("Unexpected storage status");
}

function hash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export async function createSchoolClass(request: Request) {
  const { campus, className, idempotencyKey, zones: suppliedZones } = parseClassCreation(await readBody(request, 1_895_000));
  const tour = campus.kind === "bongsun" && !campus.frontPhoto && !suppliedZones;
  const zones = tour ? tourZones : suppliedZones;
  const secret = process.env.GARDENING_STORAGE_TOKEN || (localDevelopment() ? "development-school-garden" : "");
  if (!secret) throw new Error("Shared class storage is not configured");
  const seed = (idempotencyKey || randomUUID()) + hash(JSON.stringify(tour ? [campus,className,"bongsun-v1"] : zones ? [campus,className,zones] : [campus,className]));
  const derive = (label: string) => createHmac("sha256", secret).update(label).update(seed).digest();
  const teacherKey = derive("teacher:").toString("hex");
  // Deterministic retries keep double taps in the same class. The storage
  // transaction reserves each number and reports 409 if a different class owns it.
  const tried = new Set<string>();
  for (let attempt = 0; attempt < 16; attempt++) {
    const entropy = derive("code:" + attempt + ":");
    const code = generateClassCode(() => entropy.readUInt32BE() / 2 ** 32);
    if (tried.has(code)) continue;
    tried.add(code);
    const project: SchoolProject = {
      ...(tour ? { campusTour: "bongsun-v1" as const } : {}),
      ...(zones ? {zones} : {}),
      id: "class-" + derive("id:").subarray(0, 16).toString("hex"), sharedClass: true, campusModel: campus,
      schoolName: campus.schoolName, className, title: campus.schoolName + (campus.layout ? " 학교 정원 꾸미기" : " 본관 정원 꾸미기"),
      mission: "우리 학교 본관 앞마당과 뒤뜰을 지나는 친구들을 위한 정원을 설계해 보세요.",
      classCode: code, status: "open", createdAt: new Date().toISOString(), siteImageId: null,
      miniGardenKitId: DEMO_MINI_GARDEN_KIT.id,
    };
    const result = await execute("create", code, { project, teacherHash: hash(teacherKey) });
    if (result.status === 409) continue;
    verify(result);
    return reply({ project: result.project, teacherKey }, result.status);
  }
  throw new Error("Could not allocate a class code");
}

export async function readSchoolClass(raw: string, request?: Request) {
  const result = await execute("get", classCode(raw, request));
  verify(result);
  return reply({ project: result.project });
}

export async function listSchoolWorks(raw: string, request?: Request) {
  const result = await execute("list", classCode(raw, request));
  verify(result);
  return reply({ entries: result.entries?.filter(e=>!e.studentSessionId.startsWith("garden:")) });
}

export async function submitSchoolWork(raw: string, request: Request) {
  const { entry, editKey } = parseWorkSubmission(await readBody(request, 1_500_000));
  const result = await execute("submit", classCode(raw, request), { entry, editHash: hash(editKey) });
  verify(result);
  return reply({ saved: true });
}

// The storage RPC atomically creates a seat or updates it only with its owner's
// digest. The colon namespace cannot be created by regular gallery submissions.
const zoneIndex = z.number().int().min(0).max(5);
const seatInput = z.object({
  code: z.string(),
  editKey: z.string().regex(/^[0-9a-f]{64}$/).optional(),
  zone: zoneIndex.optional(),
  zones: z.array(zoneIndex).min(1).max(6).refine(ids => new Set(ids).size === ids.length).optional(),
  team: z.number().int().min(0).max(quota - 1).optional(),
  nickname: z.string().trim().min(1).max(40).optional(),
  plan: design.optional(),
}).refine(({ zone, zones, team, plan }) =>
  zones ? team !== undefined && zone === undefined && !plan : !plan || zone !== undefined,
);

function occupiedTeam(team: number, zone: number) {
  return new HttpError(409, `${team + 1}모둠 ${"ABCDEF"[zone]} 구역은 다른 친구가 맡았어요. 내 구역을 다시 확인하고 빈 구역을 골라 주세요.`);
}

// A long gravel path can contain thousands of dabs. Existing tablets send
// plain JSON, so keep that contract and compress only after validating it.
export const gardenBodyLimit = 4_400_000;
type RoomRow = Seat & { owner: string };
type StoredRow = RoomRow & { planGzip?: string };

function storedPlan(plan?: Plan) {
  if (!plan) return {};
  const json = JSON.stringify(plan);
  if (json.length < 128_000) return { plan };
  // The existing storage function limits the entire JSON payload to 2 MB.
  const planGzip = gzipSync(json).toString("base64");
  if (planGzip.length > 1_990_000)
    throw new HttpError(413, "압축한 배치가 저장 한도를 넘었어요. 작업은 그대로 남아 있어요.");
  return { planGzip };
}

async function roomRows(code: string, includePlans = true): Promise<RoomRow[]> {
  const list = await execute("list", code);
  verify(list);
  const rows = (list.entries ?? []).filter(e => e.studentSessionId.startsWith("garden:")) as unknown as StoredRow[];
  return rows.map(({ planGzip, ...row }) => {
    if (includePlans && planGzip) {
      const bytes = gunzipSync(Buffer.from(planGzip, "base64"), { maxOutputLength: gardenBodyLimit });
      row.plan = JSON.parse(bytes.toString("utf8")) as Plan;
    }
    return row;
  });
}

export async function ownsGardenZone(code: string, editKey: string, zone: number) {
  const owner = hash(code + ":" + editKey);
  return (await roomRows(code, false)).some(row => row.owner === owner && row.zone === zone);
}

// Stream large classroom lists so several large designs can be viewed
// together. Browser fetch transparently decodes gzip back to the original JSON.
function seatReply(request: Request, seats: Seat[], saved = false) {
  const body = saved ? { saved: true, seats } : { seats };
  if (!seats.some(row => row.plan && row.plan.items.length > 1000))
    return reply(body);
  const json = Response.json(body, { headers: { "Cache-Control": "private, no-store", Vary: "Accept-Encoding" } });
  if (!json.body || !/\bgzip\b(?!\s*;\s*q=0(?:\.0*)?(?:,|$))/i.test(request.headers.get("accept-encoding") ?? ""))
    return json;
  json.headers.set("Content-Encoding", "gzip");
  return new Response(json.body.pipeThrough(new CompressionStream("gzip")), { headers: json.headers });
}

const filmInput = z.strictObject({
  teacherKey: z.string().regex(/^[a-f0-9]{64}$/),
  projectId: z.string().min(1).max(145),
  team: z.number().int().min(0).max(quota - 1),
  confirmed: z.literal(true),
});

export async function prepareTeamFilm(raw: string, request: Request) {
  const code = classCode(raw, request);
  const { teacherKey, projectId, team } = filmInput.parse(await readBody(request, 2048));
  const room = await execute("get", code);
  verify(room);
  const project = room.project;
  if (!project?.sharedClass || !project.zones || project.id !== projectId)
    throw new HttpError(404, "수업을 다시 선택해 주세요.");

  // Replaying an existing room's identical record is the storage RPC's
  // owner check. ON CONFLICT never changes the class or any student work.
  // Always use the stored project, never a project supplied by the caller.
  const owner = await execute("create", code, { project, teacherHash: hash(teacherKey) });
  if (owner.status !== 200 || owner.project?.id !== projectId)
    throw new HttpError(403, "이 수업을 연 선생님 기기에서 영상을 만들어 주세요.");

  const seats = (await roomRows(code)).map(({ seat, zone, nickname, plan }) => ({ seat, zone, nickname, plan }));
  const film = filmReview(reviewTeams(seats).groups[team]);
  if (!film.seats.length)
    throw new HttpError(409, "이 모둠에서 한 구역 이상 제출하면 영상을 만들 수 있어요.");
  return seatReply(request, film.seats);
}

function roomSeats(rows: RoomRow[], owner: string): Seat[] {
  return rows.map(row => ({
    zone: row.zone, seat: row.seat, nickname: row.nickname, plan: row.plan,
    mine: row.owner === owner,
  }));
}

// Sequence rapid double taps from the same device on this server. Storage
// still arbitrates competing claims for each (team, zone) across instances.
const pendingEdits = new Map<string, Promise<void>>();

export async function gardenRoom(request: Request) {
  const input = seatInput.parse(await readBody(request, gardenBodyLimit));
  const code = classCode(input.code, request);
  const owner = input.editKey ? hash(code + ":" + input.editKey) : "";
  const selected = input.zones ?? (input.zone === undefined ? [] : [input.zone]);
  if (!selected.length) return seatReply(request, roomSeats(await roomRows(code), owner));
  if (!owner || !input.nickname) throw new HttpError(400, "다시 입장해 주세요.");

  const previous = pendingEdits.get(owner);
  let done!: () => void;
  const current = new Promise<void>(resolve => { done = resolve; });
  pendingEdits.set(owner, current);
  try {
    await previous;
    return await saveGarden(request, code, owner, input.nickname.normalize("NFC"), selected, input);
  } finally {
    done();
    if (pendingEdits.get(owner) === current) pendingEdits.delete(owner);
  }
}

async function saveGarden(
  request: Request, code: string, owner: string, nickname: string, selected: number[],
  { team, plan, zones }: z.infer<typeof seatInput>,
) {
  const [rows, room] = await Promise.all([roomRows(code, false), execute("get", code)]);
  verify(room);
  const project = room.project;
  if (!project?.zones || project.status !== "open")
    throw new HttpError(400, "구역 수업을 먼저 열어 주세요.");

  const mine = rows.filter(row => row.owner === owner);
  const assignedTeam = team ?? mine[0]?.seat;
  for (const row of mine) {
    if (row.seat !== assignedTeam)
      throw new HttpError(409, `처음 선택한 ${row.seat + 1}모둠에서 이어서 꾸며 주세요.`);
    if (row.nickname.normalize("NFC") !== nickname)
      throw new HttpError(409, "처음 사용한 닉네임으로 다시 입장해 주세요.");
  }
  // Check the full selection before making the first reservation. Retrying
  // an existing claim must never replace a previously submitted design.
  for (const zone of selected) {
    if (!project.zones[zone]?.outline) throw new HttpError(400, "정원 구역을 확인해 주세요.");
    if (assignedTeam !== undefined &&
        rows.some(row => row.zone === zone && row.seat === assignedTeam && row.owner !== owner))
      throw occupiedTeam(assignedTeam, zone);
  }

  if (plan) {
    const zone = selected[0];
    const bounds = project.zones[zone];
    if (!mine.some(row => row.zone === zone) || !plan.items.length || plan.place !== zone)
      throw new HttpError(400, "선택한 구역을 확인해 주세요.");
    if (project.campusTour === "bongsun-v1" && isGroundPlan(plan)) {
      if (!plan.items.every(t => t.size <= 0.6 && onGround(zone, t)))
        throw new HttpError(400, "사진 속 바닥에 재료를 놓아 주세요.");
    } else if ((["x","y","w","h"] as const).some(k => plan[k] !== bounds[k]) ||
        !plan.items.every(t => fits(bounds, t, isGardenScene(zonePhoto(project.campusModel, zone))))) {
      throw new HttpError(400, "정원 경계 안에 재료를 놓아 주세요.");
    }
  }

  const editHash = hash("edit:" + owner);
  for (const zone of selected) {
    if (!plan && mine.some(row => row.zone === zone)) continue;
    // Only legacy single-area requests may omit the team on first entry.
    let seat = assignedTeam ?? 0;
    for (; seat < quota; seat++) {
      if (assignedTeam === undefined && rows.some(row => row.zone === zone && row.seat === seat)) continue;
      const id = "garden:" + zone + ":" + seat;
      const entry = {
        id, studentSessionId: id, schoolProjectId: project.id,
        submittedAt: new Date().toISOString(), zone, seat, owner, nickname, ...storedPlan(plan),
      };
      const result = await execute("submit", code, { entry, editHash });
      if (result.status === 403) {
        // An earlier zone may have succeeded. Leave it assigned to this
        // owner, then let the client refresh before choosing more zones.
        if (assignedTeam !== undefined) throw occupiedTeam(assignedTeam, zone);
        continue;
      }
      verify(result);
      break;
    }
    if (seat === quota) throw new HttpError(409, "모든 모둠에서 이 구역을 맡았어요. 다른 구역을 골라 주세요.");
  }
  if (zones) return seatReply(request, roomSeats(await roomRows(code), owner), true);
  return reply({ saved: true });
}
