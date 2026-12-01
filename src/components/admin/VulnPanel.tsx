"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  Info,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Wrench,
} from "lucide-react";

export type VulnRow = {
  id: string;
  source: string;
  pkg: string;
  version: string;
  advisoryId: string;
  aliases: string[];
  severity: string;
  summary: string;
  fixedIn: string | null;
  url: string | null;
  via: string[];
  direct: boolean;
  firstSeen: string;
  resolvedAt: string | null;
  ackBy: string | null;
  ackAt: string | null;
  ackNote: string | null;
  advice: { steps: string[]; commands: string[] };
};

export type ScanSummary = {
  at: string | null;
  ok: boolean;
  error: string | null;
  lastOkAt: string | null;
  stale: boolean;
  packages: number | null;
  node: { running: string; latest: string | null; latestSecurity: string | null } | null;
  updates: { name: string; installed: string; latest: string }[];
};

const when = (iso: string) =>
  new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "short",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Bangkok",
  }).format(new Date(iso));

/** สีต้องมีไอคอน + ข้อความกำกับเสมอ (หลักเดียวกับหน้าปัดคะแนน) */
const SEV: Record<string, { label: string; cls: string; icon: typeof Info }> = {
  critical: { label: "วิกฤต", cls: "bg-red-600 text-white ring-red-700", icon: AlertOctagon },
  high: { label: "สูง", cls: "bg-red-50 text-red-700 ring-red-200", icon: AlertTriangle },
  moderate: { label: "ปานกลาง", cls: "bg-amber-50 text-amber-800 ring-amber-200", icon: AlertTriangle },
  low: { label: "ต่ำ", cls: "bg-gray-100 text-gray-700 ring-gray-200", icon: Info },
  unknown: { label: "ไม่ระบุระดับ", cls: "bg-gray-100 text-gray-700 ring-gray-200", icon: Info },
};

function SevPill({ severity }: { severity: string }) {
  const s = SEV[severity] ?? SEV.unknown;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${s.cls}`}>
      <s.icon className="h-3 w-3" /> {s.label}
    </span>
  );
}

function CopyLine({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-lg bg-gray-900 px-3 py-1.5">
      <code className="min-w-0 flex-1 truncate font-mono text-xs text-gray-100">{text}</code>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(text).then(() => {
            setDone(true);
            setTimeout(() => setDone(false), 1500);
          });
        }}
        className="shrink-0 rounded p-1 text-gray-400 transition hover:bg-white/10 hover:text-white"
        aria-label="คัดลอกคำสั่ง"
      >
        {done ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
}

function FindingCard({ row, onChanged }: { row: VulnRow; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const acked = Boolean(row.ackAt);

  async function send(ack: boolean) {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/admin/security/findings/", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: row.id, ack, note }),
    }).catch(() => null);
    setBusy(false);
    const data = (await res?.json().catch(() => null)) as { error?: string } | null;
    if (!res?.ok) {
      setError(data?.error ?? "บันทึกไม่สำเร็จ");
      return;
    }
    setNote("");
    onChanged();
  }

  return (
    <li className={`rounded-xl p-4 ring-1 ${acked ? "bg-gray-50 ring-gray-100" : "bg-white ring-gray-200"}`}>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <SevPill severity={row.severity} />
        <span className="font-mono text-sm font-semibold text-gray-800">
          {row.pkg}@{row.version}
        </span>
        {!row.direct && row.via.length > 0 && <span className="text-xs text-gray-500">มากับ {row.via.join(", ")}</span>}
        {acked && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200">
            <CheckCircle2 className="h-3 w-3" /> รับทราบแล้ว
          </span>
        )}
      </div>
      <p className="mt-2 text-sm text-gray-700">{row.summary}</p>
      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
        <span>
          รุ่นที่แก้แล้ว: <b className="font-mono text-gray-700">{row.fixedIn ?? "ยังไม่มี"}</b>
        </span>
        <span>เจอครั้งแรก {when(row.firstSeen)}</span>
        {row.url && (
          <a href={row.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-700 hover:underline">
            {row.advisoryId}
            {row.aliases[0] ? ` · ${row.aliases[0]}` : ""} <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </p>
      {acked && (
        <p className="mt-2 rounded-lg bg-white px-3 py-2 text-xs text-gray-600 ring-1 ring-gray-100">
          <b>{row.ackBy}</b> · {row.ackAt ? when(row.ackAt) : ""} — {row.ackNote}
        </p>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:text-brand-800"
      >
        <Wrench className="h-4 w-4" /> วิธีแก้
        <ChevronDown className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="mt-2 space-y-3 rounded-xl bg-brand-50/50 p-3 ring-1 ring-brand-100">
          <ol className="list-decimal space-y-1 pl-5 text-sm text-gray-700">
            {row.advice.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          {row.advice.commands.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs text-gray-500">พิมพ์ทีละบรรทัดใน Terminal ของ VS Code ที่โฟลเดอร์โปรเจกต์ · 3 บรรทัดท้ายคือ deploy เว็บจริงสะดุด 1–2 นาที</p>
              {row.advice.commands.map((c) => (
                <CopyLine key={c} text={c} />
              ))}
            </div>
          )}
        </div>
      )}

      <div className="mt-3 border-t border-gray-100 pt-3">
        {acked ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void send(false)}
            className="text-xs text-gray-500 underline-offset-2 hover:text-gray-700 hover:underline disabled:opacity-50"
          >
            ยกเลิกการรับทราบ (กลับไปขึ้นแจ้งเตือน)
          </button>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              placeholder="เหตุผลที่ปล่อยไว้ก่อน เช่น ใช้แค่ตอน migrate ไม่รับข้อมูลจากคนนอก"
              className="min-w-0 flex-1 rounded-lg border border-gray-200 px-3 py-1.5 text-sm focus:border-brand-400 focus:outline-none"
            />
            <button
              type="button"
              disabled={busy || note.trim().length < 5}
              onClick={() => void send(true)}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-gray-800 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-gray-900 disabled:opacity-40"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} รับทราบ
            </button>
          </div>
        )}
        {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
      </div>
    </li>
  );
}

export default function VulnPanel({ open, resolved, scan }: { open: VulnRow[]; resolved: VulnRow[]; scan: ScanSummary }) {
  const router = useRouter();
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [showResolved, setShowResolved] = useState(false);

  async function scanNow() {
    setScanning(true);
    setScanError(null);
    const res = await fetch("/api/admin/security/scan/", { method: "POST" }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { error?: string } | null;
    setScanning(false);
    if (!res?.ok) setScanError(data?.error ?? "ตรวจไม่สำเร็จ");
    router.refresh();
  }

  const pending = open.filter((r) => !r.ackAt);
  const acked = open.filter((r) => r.ackAt);

  return (
    <div className="space-y-4">
      {/* สถานะรอบตรวจ — ตรวจไม่สำเร็จต้องไม่ดูเหมือน "ไม่มีช่องโหว่" */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 text-sm">
          {!scan.at ? (
            <p className="flex items-center gap-1.5 text-amber-700">
              <AlertTriangle className="h-4 w-4" /> ยังไม่เคยตรวจ — กด &quot;ตรวจเดี๋ยวนี้&quot;
            </p>
          ) : !scan.ok ? (
            <p className="flex items-center gap-1.5 text-red-700">
              <AlertOctagon className="h-4 w-4 shrink-0" />
              <span>
                <b>ตรวจรอบล่าสุดไม่สำเร็จ</b> ({when(scan.at)}) — {scan.error} · ผลด้านล่างเป็นของรอบที่สำเร็จล่าสุด
                {scan.lastOkAt ? ` (${when(scan.lastOkAt)})` : ""}
              </span>
            </p>
          ) : (
            <p className="flex items-center gap-1.5 text-gray-600">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              ตรวจล่าสุด {when(scan.at)} · {scan.packages ?? "?"} แพ็กเกจ
              {scan.node ? ` · Node ${scan.node.running}` : ""}
            </p>
          )}
          {scan.at && scan.ok && scan.stale && (
            <p className="mt-1 text-xs text-amber-700">ตรวจสำเร็จครั้งล่าสุดนานเกิน 3 วัน — ตัวตั้งเวลาอาจไม่ทำงาน</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => void scanNow()}
          disabled={scanning}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-brand-700 disabled:opacity-60"
        >
          {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          {scanning ? "กำลังตรวจ…" : "ตรวจเดี๋ยวนี้"}
        </button>
      </div>
      {scanError && <p className="text-xs text-red-600">{scanError}</p>}

      {scan.lastOkAt && open.length === 0 && (
        <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 ring-1 ring-emerald-100">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> ไม่พบช่องโหว่ที่ประกาศแล้วในแพ็กเกจที่รันอยู่
        </p>
      )}

      {pending.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-medium text-gray-500">รอจัดการ {pending.length} รายการ</p>
          <ul className="grid grid-cols-1 gap-3">
            {pending.map((r) => (
              <FindingCard key={r.id} row={r} onChanged={() => router.refresh()} />
            ))}
          </ul>
        </div>
      )}

      {acked.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-medium text-gray-500">รับทราบแล้ว ยังไม่ได้แก้ {acked.length} รายการ (ไม่ขึ้นแจ้งเตือน)</p>
          <ul className="grid grid-cols-1 gap-3">
            {acked.map((r) => (
              <FindingCard key={r.id} row={r} onChanged={() => router.refresh()} />
            ))}
          </ul>
        </div>
      )}

      {scan.updates.length > 0 && (
        <div className="rounded-xl bg-sky-50 p-4 ring-1 ring-sky-100">
          <p className="flex items-center gap-1.5 text-sm font-medium text-sky-900">
            <Info className="h-4 w-4" /> มีรุ่นใหม่ในสายเดิม (ยังไม่มีประกาศช่องโหว่ — ฐานข้อมูลมักตามข่าวไม่ทัน ควรอัปเมื่อสะดวก)
          </p>
          <ul className="mt-2 grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
            {scan.updates.map((u) => (
              <li key={u.name} className="font-mono text-xs text-sky-900">
                {u.name} {u.installed} → <b>{u.latest}</b>
              </li>
            ))}
          </ul>
        </div>
      )}

      {resolved.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowResolved((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-gray-700"
          >
            แก้แล้ว {resolved.length} รายการล่าสุด <ChevronDown className={`h-3.5 w-3.5 transition ${showResolved ? "rotate-180" : ""}`} />
          </button>
          {showResolved && (
            <ul className="mt-2 grid grid-cols-1 divide-y divide-gray-50 text-sm">
              {resolved.map((r) => (
                <li key={r.id} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                  <span className="font-mono text-xs text-gray-700">
                    {r.pkg}@{r.version}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-xs text-gray-500">{r.summary}</span>
                  <span className="shrink-0 text-xs text-gray-400">{r.resolvedAt ? when(r.resolvedAt) : ""}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
