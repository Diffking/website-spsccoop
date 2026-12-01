import { readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";

/**
 * ตรวจช่องโหว่อัตโนมัติ — เจ้าของเว็บขอ 1 ธ.ค. 2569 (แจ้งเตือนที่ admin.spsccoop.org)
 *
 * อ่านรุ่นของแพ็กเกจที่ **รันจริง** จาก package-lock.json ใน image (Dockerfile ก๊อปไว้ให้)
 * แล้วถาม 3 ที่ — ทุกทางวิ่งออกเน็ตไปบริการสาธารณะ **ไม่แตะโฮสต์ spsccoop.com เลย**
 *
 * | ที่ | ได้อะไร |
 * |---|---|
 * | api.osv.dev | ประกาศช่องโหว่ของทุกแพ็กเกจ (ฐานเดียวกับ GitHub Advisory / npm audit) |
 * | registry.npmjs.org | รุ่นใหม่ของแพ็กเกจที่ติดตั้งเอง — ฐานช่องโหว่ตามข่าวไม่ทัน จึงบอก "มีแพตช์ใหม่" แยกไว้ด้วย |
 * | nodejs.org/dist/index.json | Node รุ่นที่รันอยู่ตามหลังรุ่นที่ติดป้าย security หรือไม่ |
 *
 * ส่งออกไปแค่ **ชื่อแพ็กเกจกับเลขรุ่น** ไม่มีข้อมูลของสหกรณ์
 *
 * ⚠️ **ตรวจไม่สำเร็จ ≠ ไม่มีช่องโหว่** — ถามที่ไหนพลาดก็ถือว่าทั้งรอบพลาด ไม่แตะผลเดิมในฐาน
 * แล้วบันทึกว่าพลาด (หน้าจอขึ้น "ตรวจไม่สำเร็จ" ไม่ใช่ 0 รายการ)
 */

const TIMEOUT = 20_000;
const SETTING_KEY = "vulnScan";

export type Severity = "critical" | "high" | "moderate" | "low" | "unknown";
export const SEVERITY_ORDER: Severity[] = ["critical", "high", "moderate", "low", "unknown"];
/** ระดับที่ขึ้นแถบแดงทุกหน้าหลังบ้าน */
export const ALERT_SEVERITIES: Severity[] = ["critical", "high"];

export type UpdateRow = { name: string; installed: string; latest: string };

export type ScanState = {
  at: string;
  ok: boolean;
  error?: string;
  /** รอบล่าสุดที่ตรวจสำเร็จ — ใช้เตือนเมื่อตัวตรวจเงียบไปนาน */
  lastOkAt?: string;
  packages?: number;
  node?: { running: string; latestSecurity: string | null; latest: string | null };
  updates?: UpdateRow[];
  /** แถวใหม่ที่เพิ่งเจอรอบนี้ · แถวที่เพิ่งหายไปรอบนี้ */
  added?: number;
  resolved?: number;
  ms?: number;
};

/* ------------------------------------------------------------ เลขรุ่น */

type Ver = { n: number[]; pre: string };

function parseVer(v: string): Ver | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/.exec(v.trim());
  return m ? { n: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] ?? "" } : null;
}

/** เทียบแบบ semver หยาบ ๆ — พอสำหรับเลือกรุ่นที่แก้แล้ว · อ่านไม่ออก = เท่ากัน */
export function cmpVer(a: string, b: string): number {
  const x = parseVer(a);
  const y = parseVer(b);
  if (!x || !y) return 0;
  for (let i = 0; i < 3; i++) if (x.n[i] !== y.n[i]) return x.n[i] - y.n[i];
  if (x.pre === y.pre) return 0;
  if (!x.pre) return 1; // รุ่นจริงใหม่กว่า prerelease เลขเดียวกัน
  if (!y.pre) return -1;
  return x.pre < y.pre ? -1 : 1;
}

/* ------------------------------------------------------------ lockfile */

type LockPkg = {
  version?: string;
  dev?: boolean;
  link?: boolean;
  os?: string[];
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
};

type Installed = { name: string; version: string; via: Set<string> };

async function readLock(): Promise<{ installed: Installed[]; direct: Map<string, string> }> {
  const root = process.cwd();
  const [lockRaw, pkgRaw] = await Promise.all([
    readFile(path.join(root, "package-lock.json"), "utf-8"),
    readFile(path.join(root, "package.json"), "utf-8"),
  ]).catch(() => {
    throw new Error("อ่าน package-lock.json ในเครื่องที่รันไม่ได้ — ตรวจว่า Dockerfile ก๊อปไฟล์นี้เข้า image");
  });
  const lock = JSON.parse(lockRaw) as { packages?: Record<string, LockPkg> };
  const pkg = JSON.parse(pkgRaw) as { dependencies?: Record<string, string> };
  const direct = new Map(Object.entries(pkg.dependencies ?? {}));

  const byKey = new Map<string, Installed>();
  const nameOf = (key: string) => key.slice(key.lastIndexOf("node_modules/") + "node_modules/".length);

  for (const [key, info] of Object.entries(lock.packages ?? {})) {
    if (!key || !info.version || info.dev || info.link) continue;
    // ไฟล์ native ของระบบอื่น (win32/darwin) ไม่ได้ติดตั้งในคอนเทนเนอร์ alpine
    if (info.os && !info.os.some((o) => o === "linux" || o.startsWith("!"))) continue;
    const name = nameOf(key);
    const id = `${name}@${info.version}`;
    if (!byKey.has(id)) byKey.set(id, { name, version: info.version, via: new Set() });
  }

  // ใครลากใครเข้ามา — ไว้บอกในกล่องวิธีแก้ว่าต้องอัปตัวไหน
  for (const [key, info] of Object.entries(lock.packages ?? {})) {
    if (!key || info.dev) continue;
    const parent = nameOf(key);
    for (const dep of Object.keys({ ...info.dependencies, ...info.optionalDependencies })) {
      for (const item of byKey.values()) if (item.name === dep && parent !== dep) item.via.add(parent);
    }
  }

  return { installed: [...byKey.values()], direct };
}

/* ------------------------------------------------------------ OSV */

type OsvVuln = {
  id: string;
  summary?: string;
  details?: string;
  aliases?: string[];
  withdrawn?: string | null;
  database_specific?: { severity?: string };
  references?: { type?: string; url?: string }[];
  affected?: {
    package?: { name?: string; ecosystem?: string };
    ranges?: { type?: string; events?: { introduced?: string; fixed?: string; last_affected?: string }[] }[];
  }[];
};

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT) });
  if (!res.ok) throw new Error(`${new URL(url).host} ตอบ ${res.status}`);
  return (await res.json()) as T;
}

async function pool<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

function severityOf(v: OsvVuln): Severity {
  if (v.id.startsWith("MAL-")) return "critical"; // แพ็กเกจปลอมฝังมัลแวร์
  const s = (v.database_specific?.severity ?? "").toLowerCase();
  if (s === "critical" || s === "high" || s === "moderate" || s === "low") return s;
  if (s === "medium") return "moderate";
  return "unknown";
}

/** รุ่นแรกที่แก้แล้ว สำหรับรุ่นที่ติดตั้งอยู่ · ไม่มี = ยังไม่มีรุ่นแก้ */
function fixedFor(v: OsvVuln, name: string, version: string): string | null {
  const fixes: string[] = [];
  for (const a of v.affected ?? []) {
    if (a.package?.name !== name) continue;
    for (const r of a.ranges ?? []) {
      if (r.type !== "SEMVER" && r.type !== "ECOSYSTEM") continue;
      for (const e of r.events ?? []) if (e.fixed && cmpVer(e.fixed, version) > 0) fixes.push(e.fixed);
    }
  }
  return fixes.sort(cmpVer)[0] ?? null;
}

function advisoryUrl(v: OsvVuln): string {
  if (v.id.startsWith("GHSA-")) return `https://github.com/advisories/${v.id}`;
  return v.references?.find((r) => r.type === "ADVISORY")?.url ?? `https://osv.dev/vulnerability/${v.id}`;
}

type Found = {
  key: string;
  source: "npm" | "node";
  pkg: string;
  version: string;
  advisoryId: string;
  aliases: string[];
  severity: Severity;
  summary: string;
  fixedIn: string | null;
  url: string;
  via: string[];
  direct: boolean;
};

async function scanNpm(installed: Installed[], direct: Map<string, string>): Promise<Found[]> {
  const batch = await getJson<{ results: { vulns?: { id: string }[] }[] }>("https://api.osv.dev/v1/querybatch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      queries: installed.map((p) => ({ package: { name: p.name, ecosystem: "npm" }, version: p.version })),
    }),
  });
  if (!Array.isArray(batch.results) || batch.results.length !== installed.length) {
    throw new Error("OSV ตอบจำนวนรายการไม่ตรงกับที่ถาม");
  }

  const ids = [...new Set(batch.results.flatMap((r) => (r.vulns ?? []).map((v) => v.id)))];
  const details = new Map((await pool(ids, 4, (id) => getJson<OsvVuln>(`https://api.osv.dev/v1/vulns/${id}`))).map((v) => [v.id, v]));

  const found: Found[] = [];
  batch.results.forEach((r, i) => {
    const p = installed[i];
    const seen = new Set<string>();
    for (const { id } of r.vulns ?? []) {
      const v = details.get(id);
      if (!v || v.withdrawn) continue;
      // ฉบับเดียวกันที่มาสองรหัส (GHSA กับ CVE) เอาตัวเดียว
      if (seen.has(v.id) || (v.aliases ?? []).some((a) => seen.has(a))) continue;
      seen.add(v.id);
      for (const a of v.aliases ?? []) seen.add(a);
      found.push({
        key: `npm:${p.name}:${v.id}`,
        source: "npm",
        pkg: p.name,
        version: p.version,
        advisoryId: v.id,
        aliases: v.aliases ?? [],
        severity: severityOf(v),
        summary: (v.summary || v.details || v.id).slice(0, 300),
        fixedIn: fixedFor(v, p.name, p.version),
        url: advisoryUrl(v),
        via: [...p.via].sort(),
        direct: direct.has(p.name),
      });
    }
  });
  return found;
}

/* ------------------------------------------------------------ Node.js */

async function scanNode(): Promise<{ found: Found[]; node: NonNullable<ScanState["node"]> }> {
  const running = process.version.replace(/^v/, "");
  const major = running.split(".")[0];
  const list = await getJson<{ version: string; security: boolean }[]>("https://nodejs.org/dist/index.json");
  const line = list.filter((r) => r.version.startsWith(`v${major}.`)).sort((a, b) => cmpVer(b.version, a.version));
  const latest = line[0]?.version.replace(/^v/, "") ?? null;
  const latestSecurity = line.find((r) => r.security)?.version.replace(/^v/, "") ?? null;

  const found: Found[] = [];
  if (latestSecurity && cmpVer(running, latestSecurity) < 0) {
    found.push({
      key: `node:node:security-${latestSecurity}`,
      source: "node",
      pkg: "Node.js",
      version: running,
      advisoryId: `node-${latestSecurity}`,
      aliases: [],
      severity: "high",
      summary: `Node.js ${latestSecurity} เป็นรุ่นแพตช์ความปลอดภัย · คอนเทนเนอร์ยังรัน ${running}`,
      fixedIn: latestSecurity,
      url: `https://github.com/nodejs/node/releases/tag/v${latestSecurity}`,
      via: [],
      direct: false,
    });
  }
  return { found, node: { running, latest, latestSecurity } };
}

/* ------------------------------------------------------ รุ่นใหม่ที่ควรอัป */

async function scanUpdates(installed: Installed[], direct: Map<string, string>): Promise<UpdateRow[]> {
  const mine = [...direct.keys()]
    .map((name) => installed.find((p) => p.name === name))
    .filter((p): p is Installed => Boolean(p));
  const rows = await pool(mine, 4, async (p) => {
    const latest = (await getJson<{ version?: string }>(`https://registry.npmjs.org/${p.name.replace("/", "%2F")}/latest`)).version;
    if (!latest || latest.includes("-")) return null; // ไม่แนะนำรุ่นทดลอง
    // ข้ามรุ่นใหญ่ไม่แนะนำ — เปลี่ยนรุ่นใหญ่ต้องวางแผน ไม่ใช่งานแพตช์
    if (latest.split(".")[0] !== p.version.split(".")[0]) return null;
    return cmpVer(latest, p.version) > 0 ? { name: p.name, installed: p.version, latest } : null;
  });
  return rows.filter((r): r is UpdateRow => Boolean(r));
}

/* ------------------------------------------------------------ รอบตรวจ */

let running: Promise<ScanState> | null = null;

/** ตรวจหนึ่งรอบ · กดซ้อนกันได้ผลรอบเดียวกัน ไม่ยิงซ้ำ */
export function runVulnScan(): Promise<ScanState> {
  running ??= doScan().finally(() => {
    running = null;
  });
  return running;
}

async function doScan(): Promise<ScanState> {
  const started = Date.now();
  const prev = await scanState();
  try {
    const { installed, direct } = await readLock();
    const [npm, node, updates] = await Promise.all([scanNpm(installed, direct), scanNode(), scanUpdates(installed, direct)]);
    const found = [...npm, ...node.found];
    const now = new Date();

    const open = await db.vulnFinding.findMany({ where: { resolvedAt: null }, select: { key: true } });
    const known = new Map(
      (await db.vulnFinding.findMany({ where: { key: { in: found.map((f) => f.key) } }, select: { key: true, resolvedAt: true } })).map(
        (r) => [r.key, r],
      ),
    );

    let added = 0;
    for (const f of found) {
      const row = known.get(f.key);
      const data = {
        source: f.source,
        pkg: f.pkg,
        version: f.version,
        advisoryId: f.advisoryId,
        aliases: f.aliases,
        severity: f.severity,
        summary: f.summary,
        fixedIn: f.fixedIn,
        url: f.url,
        via: f.via,
        direct: f.direct,
        lastSeen: now,
      };
      if (!row) {
        added++;
        await db.vulnFinding.create({ data: { key: f.key, ...data, firstSeen: now } });
      } else if (row.resolvedAt) {
        // เคยแก้แล้วกลับมาโดนอีก = เรื่องใหม่ ต้องมีคนดูใหม่ ล้างการรับทราบเดิม
        added++;
        await db.vulnFinding.update({
          where: { key: f.key },
          data: { ...data, resolvedAt: null, ackBy: null, ackAt: null, ackNote: null },
        });
      } else {
        await db.vulnFinding.update({ where: { key: f.key }, data });
      }
    }

    const foundKeys = new Set(found.map((f) => f.key));
    const gone = open.map((r) => r.key).filter((k) => !foundKeys.has(k));
    if (gone.length) await db.vulnFinding.updateMany({ where: { key: { in: gone } }, data: { resolvedAt: now } });

    const state: ScanState = {
      at: now.toISOString(),
      ok: true,
      lastOkAt: now.toISOString(),
      packages: installed.length,
      node: node.node,
      updates,
      added,
      resolved: gone.length,
      ms: Date.now() - started,
    };
    await saveState(state);
    return state;
  } catch (err) {
    const state: ScanState = {
      ...prev,
      at: new Date().toISOString(),
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      added: 0,
      resolved: 0,
      ms: Date.now() - started,
    };
    await saveState(state).catch(() => {});
    return state;
  }
}

async function saveState(state: ScanState) {
  await db.setting.upsert({
    where: { key: SETTING_KEY },
    create: { key: SETTING_KEY, value: state },
    update: { value: state },
  });
}

export async function scanState(): Promise<ScanState | null> {
  const row = await db.setting.findUnique({ where: { key: SETTING_KEY } }).catch(() => null);
  return (row?.value as ScanState | undefined) ?? null;
}

/** ตัวตรวจไม่สำเร็จมานานกว่านี้ = เตือน (ตัวตั้งเวลายิงทุก 6 ชม. แต่เครื่องปิดเสาร์อาทิตย์) */
export const SCAN_STALE_H = 72;

export function scanStale(state: ScanState | null): boolean {
  if (!state?.lastOkAt) return true;
  return Date.now() - new Date(state.lastOkAt).getTime() > SCAN_STALE_H * 3_600_000;
}

/** สำหรับแถบแจ้งเตือน / ตัวเลขบนเมนู / งานค้าง — อ่านฐานอย่างเดียว ไม่แตะเครือข่าย */
export async function vulnAlert(): Promise<{ urgent: number; open: number; stale: boolean; failed: boolean }> {
  try {
    const [urgent, open, state] = await Promise.all([
      db.vulnFinding.count({ where: { resolvedAt: null, ackAt: null, severity: { in: ALERT_SEVERITIES } } }),
      db.vulnFinding.count({ where: { resolvedAt: null, ackAt: null } }),
      scanState(),
    ]);
    return { urgent, open, stale: scanStale(state), failed: state ? !state.ok : false };
  } catch {
    // ตารางยังไม่มี (ก่อน migrate) — ไม่ให้หลังบ้านทั้งหลังล้มเพราะเรื่องนี้
    return { urgent: 0, open: 0, stale: false, failed: false };
  }
}

/* ------------------------------------------------------------ วิธีแก้ */

export type FixAdvice = { steps: string[]; commands: string[] };

/** คำสั่งไม่มี "#" ตั้งใจ — cmd ของ Windows ไม่ถือว่าเป็นหมายเหตุ (เจอจริง 1 ธ.ค. 2569) */
const DEPLOY = [
  "npx tsc --noEmit",
  "npx eslint src/",
  "npm run build",
  "docker build --pull -t webcoopsmile-web .",
  "docker build --target build -t webcoopsmile-migrate .",
  "docker compose up -d web",
];

export function fixAdvice(
  f: { source: string; pkg: string; fixedIn: string | null; via: string[]; direct: boolean },
  pinned: boolean,
): FixAdvice {
  if (f.source === "node") {
    return {
      steps: [
        "ไม่ต้องแก้โค้ด — Node มากับ image node:22-alpine",
        "build ใหม่ด้วย --pull จะได้ Node รุ่นล่าสุดของสาย 22 เอง (ถ้า image ทางการยังไม่ออก ให้รอ 1–2 วัน)",
      ],
      commands: DEPLOY.slice(3),
    };
  }
  if (f.direct) {
    if (!f.fixedIn) {
      return { steps: ["ยังไม่มีรุ่นที่แก้แล้ว — รอผู้พัฒนาออกรุ่นใหม่ แล้วกด \"รับทราบ\" พร้อมเขียนเหตุผลไว้"], commands: [] };
    }
    return {
      steps: [
        `แก้ package.json ให้ ${f.pkg} เป็นรุ่น ${f.fixedIn} ขึ้นไป (คำสั่งแรกแก้ให้เอง)`,
        "รันชุดตรวจ ผ่านครบแล้วค่อย deploy (เว็บจริงสะดุด 1–2 นาที)",
        "commit + push แล้วรอบตรวจถัดไปจะขึ้นว่า \"แก้แล้ว\" เอง",
      ],
      commands: [`npm install ${pinned ? "--save-exact " : ""}${f.pkg}@${f.fixedIn}`, "npm audit --omit=dev", ...DEPLOY],
    };
  }
  const via = f.via.length ? f.via.join(", ") : "แพ็กเกจอื่น";
  return {
    steps: [
      `${f.pkg} ไม่ได้ติดตั้งเอง — มากับ ${via}`,
      f.fixedIn
        ? `ลอง npm update ก่อน ถ้า ${via} ยอมรับรุ่น ${f.fixedIn} ได้ก็จบที่ขั้นนี้ · ไม่ได้ = รอ ${via} ออกรุ่นใหม่`
        : `ยังไม่มีรุ่นที่แก้แล้ว — รอ ${via} หรือ ${f.pkg} ออกรุ่นใหม่`,
      "⚠️ ห้ามรัน npm audit fix --force — มักถอยแพ็กเกจแม่ลงรุ่นใหญ่เก่า ระบบพัง",
      "ประเมินแล้วว่าความเสี่ยงต่ำ (เช่น ใช้แค่ตอน build/migrate) ให้กด \"รับทราบ\" พร้อมเขียนเหตุผล",
    ],
    commands: f.fixedIn ? [`npm update ${f.pkg}`, `npm ls ${f.pkg}`, "npm audit --omit=dev"] : [],
  };
}

/** แพ็กเกจที่ package.json ล็อกเลขตายตัว (ไม่มี ^ ~) — ติดตั้งรุ่นแก้แล้วต้องคงแบบตายตัวไว้ */
export async function pinnedDeps(): Promise<Set<string>> {
  try {
    const pkg = JSON.parse(await readFile(path.join(process.cwd(), "package.json"), "utf-8")) as {
      dependencies?: Record<string, string>;
    };
    return new Set(Object.entries(pkg.dependencies ?? {}).filter(([, v]) => /^\d/.test(v)).map(([k]) => k));
  } catch {
    return new Set();
  }
}
