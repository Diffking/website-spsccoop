"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  EyeOff,
  FilePlus2,
  FileText,
  Loader2,
  Pencil,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import RichText from "@/components/admin/RichText";
import { useCanDelete } from "@/components/admin/AdminCaps";
import { blocksToHtml, htmlToBlocks, type Block } from "@/lib/pageBlocks";
import { fileOf, hasBadge, isRowHidden, nameFromFile, plainText, readShape, toggleBadge } from "@/lib/tableFiles";
import { hasFiles, useTableFiles } from "@/components/admin/TableFilesManager";

/**
 * การ์ดอัปโหลดเอกสาร — เลือกประเภท (หน้าประเภทของกลุ่มใน src/lib/docGroups.ts) → เพิ่ม/แก้/อัปเดตไฟล์ → บันทึก
 * · กลุ่มที่มีหน้าเดียว (รายการย่อแสดงสินทรัพย์) ไม่มีข้อเลือกประเภท
 *
 * เจ้าของเว็บขอ 15 ธ.ค. 2569 · ของเดิมต้องเข้าหน้าแก้ไข คลิกตาราง แล้วหาปุ่ม ดูแล้วไม่รู้ว่าต้องทำอะไร
 * 21 ธ.ค. 2569: ทำได้ครบในการ์ดเดียว — เพิ่ม · แก้ชื่อ · เปลี่ยนไฟล์ · ซ่อน · ย้าย · ลบ (ลบเฉพาะผู้ดูแลระบบ)
 * แต่ละแถวมีป้ายบอกว่าเปลี่ยนอะไรไป และมีแถบสรุปก่อนกดบันทึก
 * ⚠️ ไม่มีที่เก็บใหม่ — แถวต่อเข้าตารางเอกสารในเนื้อหาหน้าเดิม (ตัวอัป/AI ตั้งชื่อ ใช้ useTableFiles ตัวเดียวกับ EditUI)
 */

export type DocPage = { id: string; slug: string; title: string; body: string; folder: string };

type TableBlock = Extract<Block, { kind: "table" }>;

/** ตารางแรกในหน้าที่มีไอคอน PDF = ตารางเอกสาร */
function findDocTable(blocks: Block[]): number {
  return blocks.findIndex((b) => b.kind === "table" && readShape(b.head, b.rows).icon !== null);
}

const countDocs = (body: string) => (body.match(/class="pdf-icon/g) ?? []).length;

type Picked = { page: DocPage; blocks: Block[]; at: number };

/** แกะตารางเอกสารของหน้า — ใช้ DOMParser จึงเรียกได้เฉพาะบนเบราว์เซอร์ */
function readPage(page: DocPage): Picked | null {
  const blocks = htmlToBlocks(page.body);
  const at = findDocTable(blocks);
  return at < 0 ? null : { page, blocks, at };
}

const noop = () => () => {};

type Done = { title: string; slug: string; summary: string };

/** ข้อความ "บันทึกแล้ว" ที่ต้องรอดการโหลดหน้าใหม่ (หน้าแก้ไขโหลดใหม่หลังบันทึก) */
const FLASH_KEY = "spsc-doc-saved";

export default function DocUploadCard({
  title = "อัปโหลดเอกสารดาวน์โหลด",
  pages,
  initialId,
  inEditor = false,
}: {
  /** หัวการ์ด — ตามกลุ่มใน src/lib/docGroups.ts */
  title?: string;
  pages: DocPage[];
  /** เปิดจากหน้าแก้ไขของหน้าไหน — เลือกประเภทนั้นไว้ให้เลย */
  initialId?: string;
  /**
   * อยู่บนหน้าแก้ไข — บันทึกแล้วต้องโหลดหน้าใหม่ ไม่งั้นตัวแก้ไขข้างล่างยังถือเนื้อหาเก่า
   * แล้วพอกดบันทึกของหน้า แถวที่เพิ่งเพิ่มจะถูกทับหาย
   */
  inEditor?: boolean;
}) {
  // ฝั่งเซิร์ฟเวอร์ไม่มี DOMParser — เลือกประเภทตั้งต้นให้หลังขึ้นบนเบราว์เซอร์แล้วเท่านั้น
  const onClient = useSyncExternalStore(noop, () => true, () => false);
  const [chosen, setChosen] = useState<Picked | null | undefined>(undefined);
  const [error, setError] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  /** กลุ่มที่มีหน้าเดียว (รายการย่อแสดงสินทรัพย์) — ไม่มีให้เลือกประเภท เปิดแผงอัปไว้เลย */
  const single = pages.length === 1;
  /** เปลี่ยนเลขนี้ = เริ่มแผงอัปใหม่ (ใช้ตอนกดยกเลิกในกลุ่มหน้าเดียว ซึ่งไม่มีปุ่มเลือกประเภทให้กดกลับ) */
  const [round, setRound] = useState(0);
  const initial = useMemo(() => {
    const id = single ? pages[0].id : initialId;
    const page = onClient && id ? pages.find((p) => p.id === id) : undefined;
    return page ? readPage(page) : null;
  }, [onClient, initialId, pages, single]);
  const picked = chosen === undefined ? initial : chosen;

  if (pages.length === 0) return null;

  const pick = (page: DocPage) => {
    setDone(null);
    const next = readPage(page);
    setError(next ? "" : `หน้า “${page.title}” ไม่มีตารางเอกสาร`);
    setChosen(next);
  };
  const setPicked = (v: null) => setChosen(v);

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5 sm:p-5">
      <div className="flex items-center gap-2">
        <Upload className="h-5 w-5 text-brand-600" />
        <h2 className="text-lg font-bold text-gray-800">{title}</h2>
      </div>
      <p className="mt-1 text-sm text-gray-500">เพิ่มไฟล์ใหม่ · แก้ชื่อ · เปลี่ยนเป็นไฟล์ฉบับใหม่ · ซ่อน · จัดลำดับ ได้ครบในการ์ดนี้</p>

      {onClient && <SavedFlash />}

      {!single && <p className="mt-3 text-sm font-semibold text-gray-700">1. เลือกประเภทเอกสาร</p>}
      <div className={`mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 ${single ? "hidden" : ""}`}>
        {pages.map((p) => {
          const on = picked?.page.id === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => pick(p)}
              className={`flex min-w-0 items-center gap-2.5 rounded-xl border-2 px-3 py-2.5 text-left transition ${
                on ? "border-brand-500 bg-brand-50" : "border-gray-200 hover:border-brand-300 hover:bg-gray-50"
              }`}
            >
              <FileText className={`h-5 w-5 shrink-0 ${on ? "text-brand-600" : "text-gray-400"}`} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-gray-800">{p.title}</span>
                <span className="block text-xs text-gray-500">มีอยู่ {countDocs(p.body)} ไฟล์</span>
              </span>
            </button>
          );
        })}
      </div>

      {error && <p className="mt-3 text-sm text-red-700">{error}</p>}

      {done && (!picked || single) && <DoneNote done={done} />}

      {picked && (
        <UploadPanel
          key={`${picked.page.id}-${round}`}
          step={single ? 1 : 2}
          page={picked.page}
          blocks={picked.blocks}
          at={picked.at}
          onCancel={() => (single ? setRound((n) => n + 1) : setPicked(null))}
          onSaved={(summary) => {
            const note: Done = { title: picked.page.title, slug: picked.page.slug, summary };
            if (inEditor) {
              sessionStorage.setItem(FLASH_KEY, JSON.stringify(note));
              window.location.reload();
              return;
            }
            setDone(note);
            if (single) setRound((n) => n + 1);
            else setPicked(null);
          }}
        />
      )}
    </section>
  );
}

function DoneNote({ done }: { done: Done }) {
  return (
    <div className="mt-4 rounded-xl bg-green-50 px-3 py-2.5 text-sm text-green-800 ring-1 ring-green-200">
      <p className="flex flex-wrap items-center gap-2 font-semibold">
        <CheckCircle2 className="h-4 w-4" />
        บันทึกหน้า “{done.title}” แล้ว — {done.summary}
      </p>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-green-700">
        หน้าเว็บ spsccoop.org อัปเดตทันที · www.spsccoop.com ตามมาเองภายใน 2 นาที
        <a
          href={`https://spsccoop.org/${done.slug}/`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 font-semibold underline"
        >
          เปิดดูหน้าเว็บ <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </p>
    </div>
  );
}

/** ข้อความบันทึกแล้วหลังหน้าแก้ไขโหลดใหม่ — ขึ้นบนเบราว์เซอร์เท่านั้น (อ่าน sessionStorage) */
function SavedFlash() {
  const [done] = useState<Done | null>(() => {
    try {
      const raw = sessionStorage.getItem(FLASH_KEY);
      return raw ? (JSON.parse(raw) as Done) : null;
    } catch {
      return null;
    }
  });
  useEffect(() => {
    sessionStorage.removeItem(FLASH_KEY);
  }, []);
  return done ? <DoneNote done={done} /> : null;
}

/** ตัวระบุแถว — ไฟล์ของแถว (แถวไม่มีไฟล์ใช้ชื่อแทน) ไม่ใช้ตำแหน่ง เพราะย้ายลำดับได้ */
function rowKey(row: string[], nameCol: number, fileCol: number): string {
  return fileOf(row[fileCol] ?? "")?.href ?? `name:${plainText(row[nameCol] ?? "")}`;
}

type Status = { label: string; tone: "new" | "edit" | "hide" };

const TONE: Record<Status["tone"], string> = {
  new: "bg-green-100 text-green-800 ring-green-300",
  edit: "bg-sky-100 text-sky-800 ring-sky-300",
  hide: "bg-gray-100 text-gray-600 ring-gray-300",
};

function UploadPanel({
  step,
  page,
  blocks,
  at,
  onCancel,
  onSaved,
}: {
  /** เลขข้อของ "เพิ่มไฟล์ใหม่" — 2 เมื่อมีข้อเลือกประเภทนำหน้า · 1 เมื่อกลุ่มมีหน้าเดียว */
  step: number;
  page: DocPage;
  blocks: Block[];
  at: number;
  onCancel: () => void;
  onSaved: (summary: string) => void;
}) {
  const router = useRouter();
  const canDel = useCanDelete();
  const original = blocks[at] as TableBlock;
  const [table, setTable] = useState<TableBlock>(original);
  const [over, setOver] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  /** ไฟล์ใหม่ → ไฟล์เดิมของแถว (แถวที่กด "เปลี่ยนไฟล์") ใช้บอกว่าแถวนี้คือแถวเดิมที่อัปเดตไฟล์ ไม่ใช่แถวใหม่ */
  const [replaced, setReplaced] = useState<Record<string, string>>({});
  const api = useTableFiles(table, page.folder, (next) => setTable(next as TableBlock));
  const { busy } = api;
  const locked = !!busy || saving;

  const shape = readShape(table.head, table.rows);
  const keyOf = (row: string[]) => rowKey(row, shape.nameCol, shape.fileCol);
  const isDoc = (row: string[]) => !!plainText(row[shape.nameCol] ?? "") || !!fileOf(row[shape.fileCol] ?? "");

  const origRows = original.rows.filter(isDoc);
  const origByKey = new Map(origRows.map((row) => [keyOf(row), row]));
  const docRows = table.rows.map((row, r) => ({ row, r })).filter(({ row }) => isDoc(row));

  /** เทียบแต่ละแถวกับของเดิม — ได้ป้ายสถานะ + ตัวนับไว้ทำแถบสรุป */
  const counts = { added: 0, renamed: 0, refiled: 0, hidden: 0, shown: 0, badge: 0, removed: 0, moved: false };
  const view = docRows.map(({ row, r }) => {
    const key = keyOf(row);
    const origKey = replaced[key] ?? key;
    const orig = origByKey.get(origKey);
    const status: Status[] = [];
    if (!orig) {
      counts.added += 1;
      status.push({ label: "ใหม่", tone: "new" });
    } else {
      if (replaced[key]) {
        counts.refiled += 1;
        status.push({ label: "เปลี่ยนไฟล์แล้ว", tone: "edit" });
      }
      if (plainText(row[shape.nameCol] ?? "") !== plainText(orig[shape.nameCol] ?? "")) {
        counts.renamed += 1;
        status.push({ label: "แก้ชื่อแล้ว", tone: "edit" });
      }
      const wasHidden = isRowHidden(orig);
      if (isRowHidden(row) && !wasHidden) counts.hidden += 1;
      if (!isRowHidden(row) && wasHidden) {
        counts.shown += 1;
        status.push({ label: "แสดงอีกครั้ง", tone: "edit" });
      }
      if (shape.numCol >= 0 && hasBadge(row[shape.numCol] ?? "") !== hasBadge(orig[shape.numCol] ?? "")) counts.badge += 1;
    }
    if (isRowHidden(row)) status.push({ label: "ซ่อนอยู่", tone: "hide" });
    return { row, r, origKey, isNew: !orig, status };
  });
  const present = new Set(view.map((v) => v.origKey));
  counts.removed = origRows.filter((row) => !present.has(keyOf(row))).length;
  const keptOrder = view.filter((v) => !v.isNew).map((v) => v.origKey);
  counts.moved = keptOrder.join("\n") !== origRows.map(keyOf).filter((k) => present.has(k)).join("\n");

  const parts = [
    counts.added && `เพิ่ม ${counts.added} ไฟล์`,
    counts.renamed && `แก้ชื่อ ${counts.renamed} รายการ`,
    counts.refiled && `เปลี่ยนไฟล์ ${counts.refiled} รายการ`,
    counts.hidden && `ซ่อน ${counts.hidden} รายการ`,
    counts.shown && `แสดงอีกครั้ง ${counts.shown} รายการ`,
    counts.badge && `ปรับป้าย New ${counts.badge} รายการ`,
    counts.removed && `ลบ ${counts.removed} รายการ`,
    counts.moved && "จัดลำดับใหม่",
  ].filter(Boolean) as string[];
  const changed = JSON.stringify(table.rows) !== JSON.stringify(original.rows);
  const summary = parts.length ? parts.join(" · ") : changed ? "ปรับรายละเอียดในตาราง" : "";
  const nameless = view.filter((v) => fileOf(v.row[shape.fileCol] ?? "") && !plainText(v.row[shape.nameCol] ?? "")).length;

  async function replace(r: number, file: File) {
    const oldKey = keyOf(table.rows[r]);
    const url = await api.replaceFile(r, file);
    if (!url) return;
    setReplaced((m) => ({ ...m, [url]: m[oldKey] ?? oldKey }));
  }

  async function save() {
    setSaving(true);
    setSaveError("");
    const content = blocksToHtml(blocks.map((b, i) => (i === at ? table : b)));
    const res = await fetch(`/api/admin/pages/${page.id}/`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content }),
    }).catch(() => null);
    setSaving(false);
    if (!res?.ok) {
      const json = (await res?.json().catch(() => null)) as { error?: string } | null;
      setSaveError(json?.error ?? "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง — ที่แก้ไว้ยังอยู่ ไม่หาย");
      return;
    }
    router.refresh();
    onSaved(summary || "ไม่มีอะไรเปลี่ยน");
  }

  return (
    <div className="mt-5 space-y-3">
      {/* ---------- เพิ่มไฟล์ใหม่ ---------- */}
      <p className="text-sm font-semibold text-gray-700">{step}. เพิ่มไฟล์ใหม่ลงหน้า “{page.title}”</p>
      <label
        onDragOver={(e) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          setOver(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (!hasFiles(e) || busy) return;
          void api.addFiles(Array.from(e.dataTransfer.files));
        }}
        className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${
          over ? "border-brand-500 bg-brand-50" : "border-gray-300 bg-gray-50 hover:border-brand-400"
        } ${locked ? "pointer-events-none opacity-70" : ""}`}
      >
        {busy ? <Loader2 className="h-8 w-8 animate-spin text-brand-600" /> : <FilePlus2 className="h-8 w-8 text-brand-600" />}
        <span className="text-base font-semibold text-gray-700">{busy ?? "ลากไฟล์ PDF มาวางที่นี่ หรือกดเพื่อเลือกไฟล์"}</span>
        <span className="text-xs text-gray-500">
          เลือกหลายไฟล์พร้อมกันได้ · ระบบตั้งชื่อรายการให้ ตรวจแล้วแก้ได้ในรายการข้างล่าง
        </span>
        <input
          type="file"
          accept=".pdf,application/pdf"
          multiple
          className="hidden"
          onChange={(e) => {
            const list = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (list.length > 0 && !busy) void api.addFiles(list);
          }}
        />
      </label>

      {api.error && <p className="text-sm text-red-700">{api.error}</p>}
      {api.notice && <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-800">{api.notice}</p>}

      {/* ---------- เอกสารในหน้านี้: แก้ · อัปเดตไฟล์ · ซ่อน · ย้าย · ลบ ---------- */}
      {view.length > 0 && (
        <>
          <div>
            <p className="text-sm font-semibold text-gray-700">{step + 1}. เอกสารในหน้านี้ ({view.length} รายการ)</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1 text-xs text-gray-500">
              <Pencil className="h-3 w-3" /> กดที่ชื่อเพื่อพิมพ์แก้ · ปุ่มใต้ชื่อ: เปลี่ยนไฟล์ · ซ่อน/แสดง · ย้ายขึ้นลง
              {canDel ? " · ลบ" : " · (ลบได้เฉพาะผู้ดูแลระบบ — ให้กดซ่อนแทน)"}
            </p>
          </div>
          <ul className="grid grid-cols-1 gap-2">
            {view.map(({ row, r, isNew, status }, i) => {
              const num = row[shape.numCol] ?? "";
              const badge = shape.numCol >= 0 && hasBadge(num);
              const hidden = isRowHidden(row);
              const file = fileOf(row[shape.fileCol] ?? "");
              const guess = api.guessed.has(plainText(row[shape.nameCol] ?? ""));
              const edited = status.some((s) => s.tone === "edit");
              return (
                <li
                  key={`${r}-${file?.href ?? ""}`}
                  className={`min-w-0 rounded-xl border p-3 transition ${
                    isNew
                      ? "border-green-300 bg-green-50/60"
                      : edited
                        ? "border-sky-300 bg-sky-50/50"
                        : hidden
                          ? "border-dashed border-gray-300 bg-gray-50"
                          : "border-gray-200 bg-white"
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-2">
                    <span className="mt-1 w-7 shrink-0 text-right text-sm tabular-nums text-gray-500">
                      {shape.numCol >= 0 ? plainText(num).replace(/^\D+/, "") : `${i + 1}.`}
                    </span>
                    <div className="min-w-0 flex-1">
                      <RichText
                        as="div"
                        singleLine
                        value={row[shape.nameCol] ?? ""}
                        onChange={(html) => api.setCell(r, shape.nameCol, html)}
                        placeholder="พิมพ์ชื่อรายการ"
                        className={`rounded-md px-2 py-1 text-[15px] outline-none ring-1 transition focus:ring-2 focus:ring-brand-500 ${
                          hidden ? "text-gray-400 line-through" : "text-gray-800"
                        } ${isNew || guess ? "bg-brand-50 ring-brand-300" : "ring-transparent hover:bg-gray-50 hover:ring-gray-300"}`}
                      />
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {status.map((s) => (
                          <span key={s.label} className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${TONE[s.tone]}`}>
                            {s.label}
                          </span>
                        ))}
                        {file ? (
                          <a
                            href={file.href}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-w-0 max-w-full items-center gap-1 text-xs text-gray-500 hover:text-brand-700"
                          >
                            <FileText className="h-3.5 w-3.5 shrink-0 text-purple-600" />
                            <span className="truncate">{nameFromFile(file.name)}.pdf</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        ) : (
                          <span className="text-xs text-amber-700">ยังไม่มีไฟล์ — กด “ใส่ไฟล์”</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-9">
                    {shape.numCol >= 0 && (
                      <button
                        type="button"
                        onClick={() => api.setCell(r, shape.numCol, toggleBadge(num))}
                        disabled={locked}
                        aria-pressed={badge}
                        title={badge ? "เอาป้าย New ออก" : "ติดป้าย New"}
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold transition disabled:opacity-40 ${
                          badge
                            ? "bg-pink-100 text-pink-700 ring-1 ring-pink-300"
                            : "border border-dashed border-gray-300 text-gray-400 hover:border-pink-300 hover:text-pink-600"
                        }`}
                      >
                        New
                      </button>
                    )}
                    <label
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50 ${
                        locked ? "pointer-events-none opacity-40" : ""
                      }`}
                      title="อัปไฟล์ PDF ฉบับใหม่แทนไฟล์เดิมของรายการนี้"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> {file ? "เปลี่ยนไฟล์" : "ใส่ไฟล์"}
                      <input
                        type="file"
                        accept=".pdf,application/pdf"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = "";
                          if (f) void replace(r, f);
                        }}
                      />
                    </label>
                    {!isNew && (
                      <button
                        type="button"
                        onClick={() => api.toggleHide(r)}
                        disabled={locked}
                        aria-pressed={hidden}
                        title={hidden ? "แสดงบนหน้าเว็บอีกครั้ง" : "ซ่อนจากหน้าเว็บ (ผู้ดูแลระบบจะเห็นในรายการรอลบ)"}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ring-1 disabled:opacity-40 ${
                          hidden ? "bg-amber-50 text-amber-700 ring-amber-300" : "bg-white text-gray-600 ring-gray-200 hover:bg-gray-50"
                        }`}
                      >
                        {hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                        {hidden ? "แสดง" : "ซ่อน"}
                      </button>
                    )}
                    <span className="inline-flex overflow-hidden rounded-lg ring-1 ring-gray-200">
                      <button
                        type="button"
                        title="ย้ายขึ้น"
                        aria-label="ย้ายขึ้น"
                        onClick={() => api.moveRow(r, view[i - 1].r)}
                        disabled={i === 0 || locked}
                        className="bg-white px-1.5 py-1 text-gray-600 hover:bg-gray-50 disabled:opacity-25"
                      >
                        <ChevronUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        title="ย้ายลง"
                        aria-label="ย้ายลง"
                        onClick={() => api.moveRow(r, view[i + 1].r)}
                        disabled={i === view.length - 1 || locked}
                        className="border-l border-gray-200 bg-white px-1.5 py-1 text-gray-600 hover:bg-gray-50 disabled:opacity-25"
                      >
                        <ChevronDown className="h-4 w-4" />
                      </button>
                    </span>
                    {/* แถวที่เพิ่งอัป (ยังไม่บันทึก) เอาออกได้ทุกคน · แถวเดิมลบได้เฉพาะผู้ดูแลระบบ */}
                    {(isNew || canDel) && (
                      <button
                        type="button"
                        onClick={() => api.removeRow(r)}
                        disabled={locked}
                        title={isNew ? "เอาไฟล์ที่เพิ่งเพิ่มออก" : "ลบรายการนี้ออกจากหน้า"}
                        className="ml-auto inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> {isNew ? "เอาออก" : "ลบ"}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {/* ---------- สรุปก่อนบันทึก ---------- */}
      <div
        className={`rounded-xl px-3 py-2.5 text-sm ${
          changed ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200" : "bg-gray-50 text-gray-500"
        }`}
      >
        {changed ? (
          <>
            <span className="font-semibold">ยังไม่ได้บันทึก:</span> {summary}
            {nameless > 0 && <span className="block text-red-700">มี {nameless} รายการที่ยังไม่มีชื่อ — พิมพ์ชื่อก่อนบันทึก</span>}
          </>
        ) : (
          "ยังไม่มีอะไรเปลี่ยน — เพิ่มไฟล์ แก้ชื่อ หรือกดปุ่มที่รายการก่อน แล้วค่อยบันทึก"
        )}
      </div>

      {saveError && <p className="text-sm text-red-700">{saveError}</p>}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            if (!changed || confirm("ยกเลิกที่แก้ทั้งหมด? สิ่งที่เปลี่ยนไว้จะไม่ขึ้นเว็บ")) onCancel();
          }}
          disabled={locked}
          className="rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 disabled:opacity-40"
        >
          {changed ? "ยกเลิกที่แก้" : "ปิด"}
        </button>
        <button
          type="button"
          onClick={save}
          disabled={!changed || locked || nameless > 0}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          บันทึกขึ้นเว็บ
        </button>
      </div>
    </div>
  );
}
