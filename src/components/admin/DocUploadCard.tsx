"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChevronDown, ChevronUp, ExternalLink, Eye, EyeOff, FilePlus2, FileText, Loader2, Trash2, Upload } from "lucide-react";
import RichText from "@/components/admin/RichText";
import { blocksToHtml, htmlToBlocks, type Block } from "@/lib/pageBlocks";
import { fileOf, hasBadge, isRowHidden, nameFromFile, plainText, readShape, toggleBadge } from "@/lib/tableFiles";
import { hasFiles, useTableFiles } from "@/components/admin/TableFilesManager";

/**
 * การ์ดอัปโหลดเอกสาร — เลือกประเภท (หน้าประเภทของกลุ่มใน src/lib/docGroups.ts) → โยนไฟล์ PDF → ตรวจชื่อ → บันทึก
 * · กลุ่มที่มีหน้าเดียว (รายการย่อแสดงสินทรัพย์) ไม่มีข้อเลือกประเภท
 *
 * เจ้าของเว็บขอ 15 ธ.ค. 2569 · ของเดิมต้องเข้าหน้าแก้ไข คลิกตาราง แล้วหาปุ่ม ดูแล้วไม่รู้ว่าต้องทำอะไร
 * ⚠️ ไม่มีที่เก็บใหม่ — แถวใหม่ต่อเข้าตารางเอกสารในเนื้อหาหน้าเดิม (ตัวอัป/AI ตั้งชื่อ ใช้ useTableFiles ตัวเดียวกับ EditUI)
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
  const [done, setDone] = useState<{ title: string; slug: string; added: number } | null>(null);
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

      {done && (!picked || single) && (
        <p className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-green-50 px-3 py-2.5 text-sm text-green-800">
          <CheckCircle2 className="h-4 w-4" />
          {done.added > 0 ? `เพิ่ม ${done.added} ไฟล์ลงหน้า “${done.title}” แล้ว` : `บันทึกหน้า “${done.title}” แล้ว`}
          <a
            href={`https://spsccoop.org/${done.slug}/`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold underline"
          >
            เปิดดูหน้าเว็บ <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </p>
      )}

      {picked && (
        <UploadPanel
          key={`${picked.page.id}-${round}`}
          step={single ? 1 : 2}
          page={picked.page}
          blocks={picked.blocks}
          at={picked.at}
          onCancel={() => (single ? setRound((n) => n + 1) : setPicked(null))}
          onSaved={(added) => {
            if (inEditor) {
              window.location.reload();
              return;
            }
            setDone({ title: picked.page.title, slug: picked.page.slug, added });
            if (single) setRound((n) => n + 1);
            else setPicked(null);
          }}
        />
      )}
    </section>
  );
}

function UploadPanel({
  step,
  page,
  blocks,
  at,
  onCancel,
  onSaved,
}: {
  /** เลขข้อของ "ใส่ไฟล์" — 2 เมื่อมีข้อเลือกประเภทนำหน้า · 1 เมื่อกลุ่มมีหน้าเดียว */
  step: number;
  page: DocPage;
  blocks: Block[];
  at: number;
  onCancel: () => void;
  onSaved: (added: number) => void;
}) {
  const router = useRouter();
  const original = blocks[at] as TableBlock;
  const [table, setTable] = useState<TableBlock>(original);
  const [over, setOver] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const api = useTableFiles(table, page.folder, (next) => setTable(next as TableBlock));
  const { busy } = api;

  const shape = readShape(table.head, table.rows);
  /*
   * แถวใหม่ = แถวที่ไฟล์ไม่มีในตารางเดิม — ไม่เดาจากตำแหน่ง เพราะเรียงลำดับเองได้แล้ว
   * (ส่วน "จัดลำดับและป้าย New") แถวใหม่จึงอาจไม่ได้อยู่บนสุด/ท้ายสุดอีกต่อไป
   */
  const oldFiles = new Set(original.rows.map((row) => fileOf(row[shape.fileCol] ?? "")?.href).filter(Boolean));
  const fresh = table.rows
    .map((row, r) => ({ row, r }))
    .filter(({ row }) => {
      const href = fileOf(row[shape.fileCol] ?? "")?.href;
      return !!href && !oldFiles.has(href);
    });
  const added = fresh.length;
  const changed = JSON.stringify(table.rows) !== JSON.stringify(original.rows);
  const docRows = table.rows
    .map((row, r) => ({ row, r }))
    .filter(({ row }) => plainText(row[shape.nameCol] ?? "") || fileOf(row[shape.fileCol] ?? ""));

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
      setSaveError(json?.error ?? "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง");
      return;
    }
    router.refresh();
    onSaved(added);
  }

  return (
    <div className="mt-5 space-y-3">
      <p className="text-sm font-semibold text-gray-700">{step}. ใส่ไฟล์ PDF ลงหน้า “{page.title}”</p>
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
        className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-8 text-center transition ${
          over ? "border-brand-500 bg-brand-50" : "border-gray-300 bg-gray-50 hover:border-brand-400"
        } ${busy || saving ? "pointer-events-none opacity-70" : ""}`}
      >
        {busy ? (
          <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
        ) : (
          <FilePlus2 className="h-8 w-8 text-brand-600" />
        )}
        <span className="text-base font-semibold text-gray-700">
          {busy ?? "ลากไฟล์ PDF มาวางที่นี่ หรือกดเพื่อเลือกไฟล์"}
        </span>
        <span className="text-xs text-gray-500">เลือกหลายไฟล์พร้อมกันได้ · ระบบตั้งชื่อรายการให้ ตรวจแล้วแก้ได้</span>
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

      {fresh.length > 0 && (
        <>
          <p className="text-sm font-semibold text-gray-700">{step + 1}. ตรวจชื่อที่จะขึ้นบนเว็บ (คลิกพิมพ์แก้ได้)</p>
          <ul className="grid grid-cols-1 gap-2">
            {fresh.map(({ row, r }) => {
              const file = fileOf(row[shape.fileCol] ?? "");
              return (
                <li key={r} className="flex min-w-0 items-start gap-3 rounded-xl border border-gray-200 p-3">
                  <div className="min-w-0 flex-1">
                    <RichText
                      as="div"
                      singleLine
                      value={row[shape.nameCol] ?? ""}
                      onChange={(html) => api.setCell(r, shape.nameCol, html)}
                      placeholder="ชื่อรายการ"
                      className="rounded-md bg-brand-50 px-2 py-1 text-[15px] text-gray-800 outline-none ring-1 ring-brand-300 focus:ring-2 focus:ring-brand-500"
                    />
                    {file && (
                      <a
                        href={file.href}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1.5 inline-flex max-w-full items-center gap-1 text-xs text-gray-500 hover:text-brand-700"
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0 text-purple-600" />
                        <span className="truncate">{nameFromFile(file.name)}.pdf</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    )}
                  </div>
                  <button
                    type="button"
                    title="เอาไฟล์นี้ออก"
                    disabled={!!busy || saving}
                    onClick={() => api.removeRow(r)}
                    className="rounded-md p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {/*
        จัดลำดับและป้าย New — เจ้าของเว็บขอ 17 ธ.ค. 2569 (ป้ายค้างที่แถว 2 หลังเพิ่มแถวใหม่ขึ้นบนสุด)
        ป้ายเป็นข้อความในช่องเลขลำดับ ย้ายแถวแล้วป้ายติดไปกับแถว · บันทึกด้วยปุ่มเดียวกับตอนอัปไฟล์
      */}
      {docRows.length > 0 && (
        <>
          <p className="text-sm font-semibold text-gray-700">
            {fresh.length > 0 ? step + 2 : step + 1}. จัดลำดับและป้าย New
            <span className="ml-1.5 text-xs font-normal text-gray-500">ลูกศรย้ายขึ้น/ลง · กด New เพื่อติดหรือเอาป้ายออก · รูปตา = ซ่อนจากหน้าเว็บ (แทนการลบ)</span>
          </p>
          <ul className="grid grid-cols-1 divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200">
            {docRows.map(({ row, r }, i) => {
              const num = row[shape.numCol] ?? "";
              const badge = shape.numCol >= 0 && hasBadge(num);
              const isFresh = fresh.some((f) => f.r === r);
              const hidden = isRowHidden(row);
              return (
                <li key={`${r}-${fileOf(row[shape.fileCol] ?? "")?.href ?? ""}`} className={`flex min-w-0 items-center gap-2 px-3 py-2 ${isFresh ? "bg-brand-50/60" : hidden ? "bg-gray-50" : ""}`}>
                  <span className="w-8 shrink-0 text-right text-sm tabular-nums text-gray-500">
                    {shape.numCol >= 0 ? plainText(num).replace(/^\D+/, "") : `${i + 1}.`}
                  </span>
                  {shape.numCol >= 0 && (
                    <button
                      type="button"
                      onClick={() => api.setCell(r, shape.numCol, toggleBadge(num))}
                      disabled={!!busy || saving}
                      aria-pressed={badge}
                      title={badge ? "เอาป้าย New ออก" : "ติดป้าย New"}
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold transition disabled:opacity-40 ${
                        badge
                          ? "bg-pink-100 text-pink-700 ring-1 ring-pink-300"
                          : "border border-dashed border-gray-300 text-gray-400 hover:border-pink-300 hover:text-pink-600"
                      }`}
                    >
                      New
                    </button>
                  )}
                  <span className={`min-w-0 flex-1 truncate text-sm ${hidden ? "text-gray-400 line-through" : "text-gray-800"}`}>
                    {plainText(row[shape.nameCol] ?? "") || "(ยังไม่มีชื่อ)"}
                  </span>
                  {hidden && (
                    <span className="shrink-0 rounded-full border border-dashed border-gray-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-gray-500">
                      ซ่อนอยู่
                    </span>
                  )}
                  <button
                    type="button"
                    title={hidden ? "เลิกซ่อน — แสดงบนหน้าเว็บอีกครั้ง" : "ซ่อนจากหน้าเว็บ (ผู้ดูแลระบบจะเห็นในรายการรอลบ)"}
                    aria-pressed={hidden}
                    onClick={() => api.toggleHide(r)}
                    disabled={!!busy || saving}
                    className={`shrink-0 rounded-md p-1 hover:bg-gray-100 disabled:opacity-25 ${hidden ? "text-amber-600" : "text-gray-500"}`}
                  >
                    {hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    title="ย้ายขึ้น"
                    onClick={() => api.moveRow(r, docRows[i - 1].r)}
                    disabled={i === 0 || !!busy || saving}
                    className="shrink-0 rounded-md p-1 text-gray-500 hover:bg-gray-100 disabled:opacity-25"
                  >
                    <ChevronUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    title="ย้ายลง"
                    onClick={() => api.moveRow(r, docRows[i + 1].r)}
                    disabled={i === docRows.length - 1 || !!busy || saving}
                    className="shrink-0 rounded-md p-1 text-gray-500 hover:bg-gray-100 disabled:opacity-25"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {saveError && <p className="text-sm text-red-700">{saveError}</p>}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            if (!changed || confirm("ยกเลิก? ที่เปลี่ยนไว้จะไม่ขึ้นเว็บ")) onCancel();
          }}
          disabled={!!busy || saving}
          className="rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 disabled:opacity-40"
        >
          ยกเลิก
        </button>
        <button
          type="button"
          onClick={save}
          disabled={!changed || !!busy || saving || fresh.some(({ row }) => !plainText(row[shape.nameCol] ?? ""))}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          บันทึกขึ้นเว็บ{added > 0 ? ` (เพิ่ม ${added} ไฟล์)` : ""}
        </button>
      </div>
    </div>
  );
}
