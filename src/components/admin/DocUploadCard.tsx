"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ExternalLink, FilePlus2, FileText, Loader2, Trash2, Upload } from "lucide-react";
import RichText from "@/components/admin/RichText";
import { blocksToHtml, htmlToBlocks, type Block } from "@/lib/pageBlocks";
import { fileOf, nameFromFile, plainText, readShape } from "@/lib/tableFiles";
import { hasFiles, useTableFiles } from "@/components/admin/TableFilesManager";

/**
 * การ์ดอัปโหลดเอกสารดาวน์โหลด — เลือกประเภท (หน้าใต้ downloads/) → โยนไฟล์ PDF → ตรวจชื่อ → บันทึก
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
  pages,
  initialId,
  inEditor = false,
}: {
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
  const initial = useMemo(() => {
    const page = onClient && initialId ? pages.find((p) => p.id === initialId) : undefined;
    return page ? readPage(page) : null;
  }, [onClient, initialId, pages]);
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
        <h2 className="text-lg font-bold text-gray-800">อัปโหลดเอกสารดาวน์โหลด</h2>
      </div>

      <p className="mt-3 text-sm font-semibold text-gray-700">1. เลือกประเภทเอกสาร</p>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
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

      {done && !picked && (
        <p className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-green-50 px-3 py-2.5 text-sm text-green-800">
          <CheckCircle2 className="h-4 w-4" /> เพิ่ม {done.added} ไฟล์ลงหน้า “{done.title}” แล้ว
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
          key={picked.page.id}
          page={picked.page}
          blocks={picked.blocks}
          at={picked.at}
          onCancel={() => setPicked(null)}
          onSaved={(added) => {
            if (inEditor) {
              window.location.reload();
              return;
            }
            setDone({ title: picked.page.title, slug: picked.page.slug, added });
            setPicked(null);
          }}
        />
      )}
    </section>
  );
}

function UploadPanel({
  page,
  blocks,
  at,
  onCancel,
  onSaved,
}: {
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
  const added = Math.max(0, table.rows.length - original.rows.length);
  // แถวใหม่อยู่บนสุดหรือท้ายตาราง แล้วแต่ตารางเดิมเรียงแบบไหน
  const firstNew = shape.atTop ? 0 : table.rows.length - added;
  const fresh = table.rows.slice(firstNew, firstNew + added).map((row, i) => ({ row, r: firstNew + i }));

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
      <p className="text-sm font-semibold text-gray-700">2. ใส่ไฟล์ PDF ลงหน้า “{page.title}”</p>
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
          <p className="text-sm font-semibold text-gray-700">3. ตรวจชื่อที่จะขึ้นบนเว็บ (คลิกพิมพ์แก้ได้)</p>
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

      {saveError && <p className="text-sm text-red-700">{saveError}</p>}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            if (added === 0 || confirm("ยกเลิก? ไฟล์ที่ใส่ไว้จะไม่ขึ้นเว็บ")) onCancel();
          }}
          disabled={!!busy || saving}
          className="rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 disabled:opacity-40"
        >
          ยกเลิก
        </button>
        <button
          type="button"
          onClick={save}
          disabled={added === 0 || !!busy || saving || fresh.some(({ row }) => !plainText(row[shape.nameCol] ?? ""))}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          บันทึกขึ้นเว็บ{added > 0 ? ` (${added} ไฟล์)` : ""}
        </button>
      </div>
    </div>
  );
}
