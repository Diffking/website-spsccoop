"use client";

import { useState } from "react";
import { Save, Loader2, Plus, Trash2, Eye, ChevronUp, ChevronDown, Images } from "lucide-react";
import {
  MAX_AUTO_ENTER_SECONDS,
  SLIDE_ROUNDS,
  SLIDE_SECONDS,
  splashSlide,
  type SplashContent,
  type SplashOccasion,
  type SplashRepeat,
  type SplashTiming,
} from "@/content/splash";
import { DEFAULT_SPLASH_BG, SPLASH_BACKGROUNDS } from "@/lib/splashTheme";

const BLANK: SplashOccasion = {
  id: "",
  name: "",
  enabled: true,
  from: "",
  to: "",
  image: "",
  alt: "",
  headline: "",
  bg: DEFAULT_SPLASH_BG,
  subtext: "",
};

const TIMING_CHOICES: { value: SplashTiming; label: string; hint: string }[] = [
  {
    value: "schedule",
    label: "ตามวันที่ที่ตั้งไว้",
    hint: "ขึ้นเองเมื่อถึงช่วงวันของแต่ละวันสำคัญ แล้วหยุดเองเมื่อเลยวัน",
  },
  {
    value: "now",
    label: "แสดงเดี๋ยวนี้เลย",
    hint: "ไม่ต้องรอถึงวัน ใช้ตอนอยากประกาศทันที หรือขอดูก่อนถึงวันจริง",
  },
];

const REPEAT_CHOICES: { value: SplashRepeat; label: string; hint: string }[] = [
  {
    value: "session",
    label: "ครั้งเดียวต่อการเข้าเว็บ",
    hint: "เห็นแล้วเดินดูหน้าอื่นต่อได้ ไม่โดนเด้งซ้ำจนกว่าจะปิดเบราว์เซอร์",
  },
  {
    value: "always",
    label: "ทุกครั้งที่กลับมาหน้าแรก",
    hint: "เด้งซ้ำได้เรื่อย ๆ (เว้น 3 นาทีหลังกดเข้าเว็บ ไม่งั้นจะวนจนเข้าเว็บไม่ได้)",
  },
];

/** "MM-DD" หรือ "YYYY-MM-DD" เท่านั้น — เช็คฝั่งหน้าจอก่อนจะได้บอกทันทีไม่ต้องรอเซิร์ฟเวอร์ */
function badDate(value: string): boolean {
  return !/^(?:\d{4}-)?\d{2}-\d{2}$/.test(value.trim());
}

/**
 * แผงสไลด์ — เปิดวันสำคัญไว้หลายรายการ หน้า /splash/ จะสลับภาพตามลำดับในรายการข้างล่าง
 * (เจ้าของเว็บขอ 14 ธ.ค. 2569: ภาพละ 3 วิ · วน 2 รอบ · ค้างภาพสุดท้าย · จัดลำดับเองได้)
 */
function SlideControl({
  content,
  setContent,
}: {
  content: SplashContent;
  setContent: (fn: (prev: SplashContent) => SplashContent) => void;
}) {
  const on = content.occasions.filter((o) => o.enabled && o.image.trim());
  const { ms, rounds } = splashSlide(content);
  const seconds = ms / 1000;
  const total = on.length * rounds;
  const last = on[on.length - 1];

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
      <div className="flex items-start gap-2">
        <Images className="mt-0.5 h-5 w-5 shrink-0 text-brand-500" />
        <div>
          <h2 className="font-semibold text-gray-800">สไลด์ (เมื่อเปิดไว้มากกว่า 1 ภาพ)</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-gray-500">
            ภาพค่อย ๆ จางซ้อนกันอย่างเป็นทางการ · เรียงตามลำดับในรายการวันสำคัญข้างล่าง
            (ใช้ปุ่ม ▲▼ จัดลำดับ) · ครบรอบแล้วค้างภาพสุดท้าย · ผู้เข้าเว็บกดจุดใต้ภาพเลือกดูเองได้
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-4">
        <label className="block">
          <span className="text-sm text-gray-600">ภาพละกี่วินาที</span>
          <input
            type="number"
            min={SLIDE_SECONDS.min}
            max={SLIDE_SECONDS.max}
            step={0.5}
            value={content.slideSeconds ?? SLIDE_SECONDS.fallback}
            onChange={(e) => setContent((prev) => ({ ...prev, slideSeconds: Number(e.target.value) }))}
            className="mt-1 block w-28 rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-brand-400"
          />
          <span className="mt-1 block text-xs text-gray-400">
            {SLIDE_SECONDS.min}–{SLIDE_SECONDS.max} วินาที
          </span>
        </label>
        <label className="block">
          <span className="text-sm text-gray-600">วนกี่รอบ</span>
          <input
            type="number"
            min={SLIDE_ROUNDS.min}
            max={SLIDE_ROUNDS.max}
            value={content.slideRounds ?? SLIDE_ROUNDS.fallback}
            onChange={(e) => setContent((prev) => ({ ...prev, slideRounds: Number(e.target.value) }))}
            className="mt-1 block w-28 rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-brand-400"
          />
          <span className="mt-1 block text-xs text-gray-400">
            {SLIDE_ROUNDS.min}–{SLIDE_ROUNDS.max} รอบ แล้วค้างภาพสุดท้าย
          </span>
        </label>
      </div>

      <div className="mt-3 rounded-xl bg-gray-50 p-3">
        <p className="text-xs font-medium text-gray-600">ผู้เข้าเว็บจะเห็นตามลำดับนี้</p>
        {on.length <= 1 ? (
          <p className="mt-1.5 text-sm text-gray-500">
            {on.length === 0
              ? "ยังไม่มีวันสำคัญที่เปิดไว้"
              : "เปิดไว้ภาพเดียว — แสดงภาพนิ่ง ไม่สลับ"}
          </p>
        ) : (
          <>
            <ol className="mt-2 flex flex-wrap items-center gap-2">
              {Array.from({ length: total }, (_, k) => {
                const o = on[k % on.length];
                const end = k === total - 1;
                return (
                  <li key={k} className="flex items-center gap-2">
                    <span
                      className={`flex items-center gap-1.5 rounded-lg bg-white py-1 pl-1 pr-2 text-xs ring-1 ${
                        end ? "ring-brand-400" : "ring-gray-200"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={o.image} alt="" className="h-7 w-7 rounded object-cover" />
                      <span className="max-w-[9rem] truncate text-gray-700">{o.name}</span>
                      {end && <span className="font-medium text-brand-600">ค้าง</span>}
                    </span>
                    {!end && <span className="text-gray-300">→</span>}
                  </li>
                );
              })}
            </ol>
            <p className="mt-2 text-xs text-gray-500">
              ภาพละ {seconds} วินาที · รวมราว {Math.round((total - 1) * seconds)} วินาที
              แล้วค้างที่ “{last.name}”
              {(content.timing ?? "schedule") === "schedule" &&
                " · โหมดตามวันที่: สไลด์จะมีเฉพาะภาพที่ถึงช่วงวันของตัวเองในวันนั้น"}
            </p>
          </>
        )}
      </div>
    </section>
  );
}

export default function SplashManager({ initial }: { initial: SplashContent }) {
  const [content, setContent] = useState<SplashContent>(initial);
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  function setOccasion(index: number, patch: Partial<SplashOccasion>) {
    setContent((prev) => ({
      ...prev,
      occasions: prev.occasions.map((o, i) => (i === index ? { ...o, ...patch } : o)),
    }));
  }

  function addOccasion() {
    setContent((prev) => ({
      ...prev,
      occasions: [...prev.occasions, { ...BLANK, id: `occasion-${Date.now()}` }],
    }));
  }

  /** เลื่อนขึ้น/ลง — ลำดับในรายการ = ลำดับที่ภาพขึ้นในสไลด์ */
  function moveOccasion(index: number, by: -1 | 1) {
    setContent((prev) => {
      const to = index + by;
      if (to < 0 || to >= prev.occasions.length) return prev;
      const list = [...prev.occasions];
      [list[index], list[to]] = [list[to], list[index]];
      return { ...prev, occasions: list };
    });
  }

  function removeOccasion(index: number) {
    setContent((prev) => ({
      ...prev,
      occasions: prev.occasions.filter((_, i) => i !== index),
    }));
  }

  async function save() {
    const broken = content.occasions.find(
      (o) => !o.id.trim() || !o.name.trim() || !o.image.trim() || badDate(o.from) || badDate(o.to),
    );
    if (broken) {
      setStatus({
        kind: "error",
        text: `"${broken.name || broken.id || "วันสำคัญใหม่"}" กรอกไม่ครบ — ต้องมีชื่อ, รูป และวันที่รูปแบบ MM-DD หรือ YYYY-MM-DD`,
      });
      return;
    }

    setBusy(true);
    setStatus(null);

    const response = await fetch("/api/admin/splash/", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(content),
    });
    const data = await response.json().catch(() => ({}));

    setStatus(
      response.ok
        ? { kind: "ok", text: "บันทึกแล้ว" }
        : { kind: "error", text: data.error ?? "บันทึกไม่สำเร็จ" },
    );
    setBusy(false);
  }

  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
        <h2 className="font-semibold text-gray-800">สวิตช์ใหญ่</h2>
        <p className="mt-0.5 text-xs text-gray-500">
          ปิดแล้วหน้า splash จะไม่เด้งเลย ไม่ว่าวันสำคัญจะตรงวันหรือไม่
        </p>

        <label className="mt-3 flex items-center gap-3 rounded-xl bg-gray-50 p-3">
          <input
            type="checkbox"
            checked={content.enabled}
            onChange={(e) => setContent((prev) => ({ ...prev, enabled: e.target.checked }))}
            className="h-4 w-4 accent-brand-500"
          />
          <span className="text-sm text-gray-700">
            {content.enabled ? "เปิดใช้งานหน้าวันสำคัญ" : "ปิดอยู่ — ผู้เข้าเว็บจะเข้าหน้าแรกตรงๆ"}
          </span>
        </label>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <fieldset className="rounded-xl bg-gray-50 p-3">
            <legend className="px-1 text-xs font-medium text-gray-600">แสดงเมื่อไหร่</legend>
            {TIMING_CHOICES.map((choice) => (
              <label key={choice.value} className="mt-1.5 flex items-start gap-2">
                <input
                  type="radio"
                  name="splash-timing"
                  checked={(content.timing ?? "schedule") === choice.value}
                  onChange={() => setContent((prev) => ({ ...prev, timing: choice.value }))}
                  className="mt-0.5 h-4 w-4 accent-brand-500"
                />
                <span>
                  <span className="block text-sm text-gray-700">{choice.label}</span>
                  <span className="block text-xs leading-relaxed text-gray-500">{choice.hint}</span>
                </span>
              </label>
            ))}
          </fieldset>

          <fieldset className="rounded-xl bg-gray-50 p-3">
            <legend className="px-1 text-xs font-medium text-gray-600">แสดงบ่อยแค่ไหน</legend>
            {REPEAT_CHOICES.map((choice) => (
              <label key={choice.value} className="mt-1.5 flex items-start gap-2">
                <input
                  type="radio"
                  name="splash-repeat"
                  checked={(content.repeat ?? "session") === choice.value}
                  onChange={() => setContent((prev) => ({ ...prev, repeat: choice.value }))}
                  className="mt-0.5 h-4 w-4 accent-brand-500"
                />
                <span>
                  <span className="block text-sm text-gray-700">{choice.label}</span>
                  <span className="block text-xs leading-relaxed text-gray-500">{choice.hint}</span>
                </span>
              </label>
            ))}
          </fieldset>
        </div>

        <label className="mt-3 block">
          <span className="text-sm text-gray-600">ข้อความบนปุ่มเข้าเว็บ</span>
          <input
            value={content.buttonText}
            onChange={(e) => setContent((prev) => ({ ...prev, buttonText: e.target.value }))}
            className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-brand-400"
          />
        </label>

        <label className="mt-3 block">
          <span className="text-sm text-gray-600">นับถอยหลังแล้วพาเข้าเว็บเอง (วินาที)</span>
          <input
            type="number"
            min={0}
            max={MAX_AUTO_ENTER_SECONDS}
            value={content.autoEnterSeconds ?? 0}
            onChange={(e) =>
              setContent((prev) => ({ ...prev, autoEnterSeconds: Number(e.target.value) }))
            }
            className="mt-1 w-28 rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-brand-400"
          />
          <span className="mt-1 block text-xs leading-relaxed text-gray-500">
            0 = ไม่นับ ให้ผู้เข้าเว็บกดปุ่มเอง (ค่าตั้งต้น) · ใส่เลขอื่นจะมีวงแหวนนับถอยหลังตัวใหญ่
            อยู่ใต้ปุ่ม ครบแล้วพาเข้าหน้าแรกให้เอง — เอาเมาส์ชี้ค้างไว้จะหยุดนับ และมีปุ่ม
            “หยุดนับถอยหลัง” ให้กดด้วย · สูงสุด {MAX_AUTO_ENTER_SECONDS} วินาที ·
            ตอนกดดูตัวอย่างจะไม่นับ จะได้ตรวจงานได้
          </span>
        </label>
      </section>

      <SlideControl content={content} setContent={setContent} />

      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-gray-800">วันสำคัญ</h2>
            <p className="mt-0.5 text-xs text-gray-500">
              ใส่ช่วงวันที่ไว้ล่วงหน้าได้ พอถึงวันเว็บจะแสดงเอง เลยวันแล้วก็หยุดเอง
            </p>
          </div>
          <button
            onClick={addOccasion}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-500 px-3 py-1.5 text-sm font-medium text-white shadow transition hover:bg-brand-600"
          >
            <Plus className="h-4 w-4" /> เพิ่ม
          </button>
        </div>

        {content.occasions.length === 0 && (
          <p className="mt-4 rounded-xl bg-gray-50 py-8 text-center text-sm text-gray-400">
            ยังไม่มีวันสำคัญ — กด “เพิ่ม” เพื่อเริ่ม
          </p>
        )}

        <div className="mt-3 space-y-3">
          {content.occasions.map((o, i) => (
            <div key={i} className="rounded-xl border border-gray-200 p-3">
              <div className="flex items-center gap-2">
                <div className="flex shrink-0 flex-col">
                  <button
                    type="button"
                    onClick={() => moveOccasion(i, -1)}
                    disabled={i === 0}
                    title="เลื่อนขึ้น (ขึ้นก่อนในสไลด์)"
                    className="rounded p-0.5 text-gray-400 transition hover:bg-gray-100 hover:text-brand-600 disabled:opacity-25 disabled:hover:bg-transparent"
                  >
                    <ChevronUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveOccasion(i, 1)}
                    disabled={i === content.occasions.length - 1}
                    title="เลื่อนลง (ขึ้นทีหลังในสไลด์)"
                    className="rounded p-0.5 text-gray-400 transition hover:bg-gray-100 hover:text-brand-600 disabled:opacity-25 disabled:hover:bg-transparent"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </div>
                <span
                  title="ลำดับในสไลด์"
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                    o.enabled ? "bg-brand-50 text-brand-700" : "bg-gray-100 text-gray-400"
                  }`}
                >
                  {i + 1}
                </span>
                <input
                  value={o.name}
                  onChange={(e) => setOccasion(i, { name: e.target.value })}
                  placeholder="ชื่อวันสำคัญ (ใช้ในหลังบ้านเท่านั้น)"
                  className="min-w-0 flex-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm font-medium outline-none focus:border-brand-400"
                />
                <label className="flex shrink-0 items-center gap-1.5 text-xs text-gray-500">
                  <input
                    type="checkbox"
                    checked={o.enabled}
                    onChange={(e) => setOccasion(i, { enabled: e.target.checked })}
                    className="h-4 w-4 accent-brand-500"
                  />
                  เปิด
                </label>
                <a
                  href={`/splash/?preview=${encodeURIComponent(o.id)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="ดูตัวอย่าง (เปิดแท็บใหม่)"
                  className="shrink-0 rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-brand-600"
                >
                  <Eye className="h-4 w-4" />
                </a>
                <button
                  onClick={() => removeOccasion(i)}
                  title="ลบ"
                  className="shrink-0 rounded-lg p-1.5 text-gray-400 transition hover:bg-red-50 hover:text-red-500"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs text-gray-500">ตั้งแต่วันที่</span>
                  <input
                    value={o.from}
                    onChange={(e) => setOccasion(i, { from: e.target.value })}
                    placeholder="10-13 (ทุกปี) หรือ 2569-10-13"
                    className={`mt-1 w-full rounded-lg border px-2.5 py-1.5 text-sm outline-none focus:border-brand-400 ${
                      o.from && badDate(o.from) ? "border-red-300 bg-red-50" : "border-gray-200"
                    }`}
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-gray-500">ถึงวันที่</span>
                  <input
                    value={o.to}
                    onChange={(e) => setOccasion(i, { to: e.target.value })}
                    placeholder="10-13"
                    className={`mt-1 w-full rounded-lg border px-2.5 py-1.5 text-sm outline-none focus:border-brand-400 ${
                      o.to && badDate(o.to) ? "border-red-300 bg-red-50" : "border-gray-200"
                    }`}
                  />
                </label>
              </div>

              <label className="mt-2.5 block">
                <span className="text-xs text-gray-500">
                  ที่อยู่รูป — วางไฟล์ไว้ใน public แล้วใส่เส้นทาง เช่น /content/splash/ชื่อไฟล์.jpg
                </span>
                <input
                  value={o.image}
                  onChange={(e) => setOccasion(i, { image: e.target.value })}
                  placeholder="/content/splash/remembrance.jpg"
                  className="mt-1 w-full rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm outline-none focus:border-brand-400"
                />
              </label>

              {o.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={o.image}
                  alt=""
                  className="mt-2 h-28 w-auto rounded-lg bg-gray-900 object-contain ring-1 ring-gray-200"
                />
              )}

              {/* พื้นหลังของหน้าวันสำคัญนี้ — แต่ละวันโทนภาพไม่เหมือนกัน เลือกแยกกันได้ */}
              <div className="mt-2.5">
                <span className="text-xs text-gray-500">สีพื้นหลังของหน้านี้</span>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {SPLASH_BACKGROUNDS.map((b) => (
                    <button
                      key={b.key}
                      type="button"
                      title={b.label}
                      onClick={() => setOccasion(i, { bg: b.key })}
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                        (o.bg ?? DEFAULT_SPLASH_BG) === b.key
                          ? "bg-gray-900 text-white"
                          : "bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50"
                      }`}
                    >
                      <span
                        style={{ background: b.swatch }}
                        className="h-3 w-3 rounded-full ring-1 ring-black/20"
                      />
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="mt-2.5 block">
                <span className="text-xs text-gray-500">คำอธิบายรูป (สำหรับคนตาบอด/ตอนรูปโหลดไม่ขึ้น)</span>
                <input
                  value={o.alt}
                  onChange={(e) => setOccasion(i, { alt: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm outline-none focus:border-brand-400"
                />
              </label>

              <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs text-gray-500">หัวข้อใต้ภาพ (เว้นว่างได้)</span>
                  <input
                    value={o.headline}
                    onChange={(e) => setOccasion(i, { headline: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm outline-none focus:border-brand-400"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-gray-500">ข้อความเสริม (เว้นว่างได้)</span>
                  <input
                    value={o.subtext}
                    onChange={(e) => setOccasion(i, { subtext: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm outline-none focus:border-brand-400"
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="flex items-center gap-3">
        <button
          onClick={save}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-full bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white shadow transition hover:bg-brand-700 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          บันทึกหน้าวันสำคัญ
        </button>
        {status && (
          <span className={`text-sm ${status.kind === "ok" ? "text-emerald-600" : "text-red-500"}`}>
            {status.text}
          </span>
        )}
      </div>
    </div>
  );
}
