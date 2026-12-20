/**
 * กรอง HTML ของหน้าเนื้อหาให้เหลือเฉพาะแท็กที่ปลอดภัย
 *
 * เนื้อหาถูกเอาไปวางบนหน้าเว็บด้วย dangerouslySetInnerHTML ถ้ามี <script>
 * หรือ onclick ปนมา คนที่เปิดหน้านั้นจะโดนรันโค้ดทันที — ตัวกรองนี้จึงเป็นด่านบังคับ
 * ใช้กับผลลัพธ์จาก AI เป็นหลัก (เชื่อไม่ได้ 100%) และใช้ซ้ำได้ถ้าวันหนึ่งจะกรองของที่พิมพ์เองด้วย
 *
 * เขียนเป็น regex ล้วน ไม่พึ่งไลบรารีนอก เพราะรันฝั่งเซิร์ฟเวอร์ที่ไม่มี DOM
 * และรายการแท็กที่ใช้จริงในหน้าเนื้อหาสหกรณ์มีไม่กี่ตัว
 */

const ALLOWED = new Set([
  "p", "h2", "h3", "h4", "ul", "ol", "li", "strong", "em", "b", "i", "u",
  "a", "br", "hr", "blockquote",
  "table", "thead", "tbody", "tr", "th", "td",
  "img", "figure", "figcaption", "div", "span",
]);

/**
 * class ที่ยอมให้ติดมาได้ — ใช้คุมการวางรูปเท่านั้น (ดู .prose-page ใน globals.css)
 * นอกรายการนี้ตัดทิ้งหมด กัน class แปลกปลอมมาทับสไตล์ของเว็บ
 */
export const ALLOWED_CLASSES = new Set([
  "left", "right", "small", "wide", "image-row",
  // แท็บเมนูและการ์ดเอกสาร PDF — PageContent เอาไปทำเป็นแท็บกดได้จริงตอนแสดงผล
  // ebook-name = ชื่อไฟล์บนการ์ด PDF ที่แถบเครื่องมือเป็นคนใส่ให้เอง
  // ลืมใส่ไว้ตั้งแต่แรก ผลคือถ้า AI จัดรูปแบบหน้าที่มีการ์ด PDF ชื่อไฟล์จะกลายเป็นข้อความเปล่า
  "tabs", "tab", "ebook", "ebook-name", "pdf-icon", "pdf-icon-read", "read", "badge",
  // row-hidden = ป้าย "ซ่อนอยู่" ของแถวตาราง (ดู stripHiddenRows ใน tableFiles.ts) · ลืมใส่ = ซ่อนแล้วแถวกลับมาเองตอนบันทึก
  "row-hidden",
  // ขนาดไอคอน PDF
  "size-40", "size-50", "size-64", "size-80",
  // การ์ดลิงก์แบบตาราง (ดู .cards ใน globals.css)
  "cards", "card", "card-badge", "card-text", "card-title", "card-sub",
  // สีของการ์ด
  "blue", "green", "amber", "pink", "purple", "teal", "gray",
  // ทำเนียบบุคลากร (ดู .people ใน globals.css) — cols-N คือจำนวนคนต่อแถว
  // no-caption = ซ่อนชื่อ/ตำแหน่งใต้รูป (รูปมีชื่อพิมพ์ติดมาในภาพแล้ว)
  // ⚠️ ลืมใส่ที่นี่ = ตัวกรองกินคลาสทิ้งตอนกดบันทึก ชื่อจะเด้งกลับมาเองโดยไม่มีอะไรฟ้อง
  "people", "person", "person-name", "person-role", "no-caption",
  // หมุดอัตราดอกเบี้ยดึงสด — เนื้อในถูกใส่ให้ตอน render (ดู src/lib/liveRates.ts)
  // ไม่มีคลาสนี้ใน ALLOWED_CLASSES หมุดจะโดนตัวกรองกินตอนเจ้าหน้าที่กดบันทึก
  "live-deposit-rates", "live-loan-rates", "welfare-view",
  // หมุดตารางรถตู้ออกหน่วย (ดู src/lib/liveVan.ts)
  "live-van-schedule",
  "cols-2", "cols-3", "cols-4", "cols-5",
]);

/** แอตทริบิวต์ที่ยอมให้ติดมากับแต่ละแท็ก — นอกจากนี้ตัดทิ้งหมด รวมถึง style และ on* ทุกตัว */
const ALLOWED_ATTRS: Record<string, string[]> = {
  a: ["href", "target", "rel", "class", "download", "title", "aria-label", "style"],
  span: ["class"],
  img: ["src", "alt", "width", "height"],
  th: ["colspan", "rowspan"],
  td: ["colspan", "rowspan"],
  figure: ["class"],
  // data-title = ชื่อบนปุ่มแท็บ / ชื่อเอกสาร
  div: ["class", "data-title"],
};

/** ค่า href/src ที่ยอมรับ — กัน javascript: และ data: ที่ใช้ยิงสคริปต์ได้ */
const safeUrl = (value: string) =>
  /^(https?:\/\/|\/|#|mailto:|tel:)/i.test(value.trim()) ? value.trim() : "";

function cleanAttrs(tag: string, raw: string): string {
  const allowed = ALLOWED_ATTRS[tag];
  if (!allowed) return "";

  const out: string[] = [];
  const pattern = /([a-zA-Z-]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(raw)) !== null) {
    const name = match[1].toLowerCase();
    if (!allowed.includes(name)) continue;

    let value = match[3] ?? match[4] ?? "";
    if (name === "href" || name === "src") {
      value = safeUrl(value);
      if (!value) continue;
    }
    /*
     * style เปิดให้ใช้ได้ทางเดียวคือกำหนดขนาดไอคอน PDF (--pdf-size: 50px)
     * เพราะต้องให้เจ้าหน้าที่ตั้งขนาดเป็นตัวเลขอะไรก็ได้ ซึ่งทำด้วย class ตายตัวไม่ได้
     * นอกจากรูปแบบนี้ตัดทิ้งทั้งหมด — style เปิดกว้างคือช่องให้ยัดโค้ดแต่งหน้าเว็บได้ทั้งหน้า
     */
    if (name === "style") {
      const size = /^\s*--pdf-size:\s*(\d{1,3})px\s*;?\s*$/.exec(value);
      if (!size) continue;
      value = `--pdf-size:${size[1]}px`;
    }
    if (name === "class") {
      value = value.split(/\s+/).filter((c) => ALLOWED_CLASSES.has(c)).join(" ");
      if (!value) continue;
    }
    out.push(`${name}="${value.replace(/"/g, "&quot;")}"`);
  }

  // ลิงก์ที่เปิดแท็บใหม่ต้องมี rel กันหน้าปลายทางเข้าถึง window.opener ของเรา
  if (tag === "a" && out.some((a) => a.startsWith('target="_blank"'))) {
    if (!out.some((a) => a.startsWith("rel="))) out.push('rel="noopener noreferrer"');
  }
  return out.length > 0 ? ` ${out.join(" ")}` : "";
}

export function cleanPageHtml(html: string): string {
  return (
    html
      // เอาก้อนที่รันโค้ดได้ออกทั้งก้อนก่อน (เนื้อในไม่ใช่ข้อความที่ต้องเก็บ)
      .replace(/<(script|style|iframe|object|embed)[\s\S]*?<\/\1>/gi, "")
      .replace(/<!--[\s\S]*?-->/g, "")
      // แล้วค่อยไล่ทีละแท็ก — ที่ไม่อยู่ในรายการให้ตัดเฉพาะตัวแท็ก ข้อความข้างในยังอยู่
      .replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)((?:\s[^>]*)?)\/?>/g, (whole, name: string, attrs: string) => {
        const tag = name.toLowerCase();
        if (!ALLOWED.has(tag)) return "";
        if (whole.startsWith("</")) return `</${tag}>`;
        const selfClosing = tag === "br" || tag === "hr" || tag === "img";
        return `<${tag}${cleanAttrs(tag, attrs)}${selfClosing ? "" : ""}>`;
      })
      .trim()
  );
}

/**
 * โครงสร้างที่ห้ามหายหลัง AI จัดรูปแบบ — รูป แท็บเมนู การ์ดไฟล์
 *
 * AI ตอบไม่เหมือนเดิมทุกครั้ง วันดีคืนดีมันยุบ <div class="tabs"> ทิ้งแล้วแท็บหายทั้งหน้า
 * (เกิดขึ้นมาแล้วกับหน้าแผนงาน) สั่งในคำสั่งอย่างเดียวไม่พอ ต้องนับของก่อน-หลังเทียบกัน
 */
const KEEP_PATTERNS: { name: string; pattern: RegExp }[] = [
  { name: "รูปภาพ", pattern: /<img\b/gi },
  { name: "แท็ปเมนู", pattern: /class="[^"]*\btabs\b/gi },
  { name: "หัวข้อแท็บ", pattern: /class="[^"]*\btab\b/gi },
  { name: "แถวรูป", pattern: /class="[^"]*\bimage-row\b/gi },
  { name: "การ์ดไฟล์ PDF", pattern: /class="[^"]*\bebook\b/gi },
  { name: "การ์ดลิงก์", pattern: /class="[^"]*\bcards\b/gi },
  { name: "ทำเนียบบุคลากร", pattern: /class="[^"]*\bpeople\b/gi },
  { name: "รายชื่อในทำเนียบ", pattern: /class="[^"]*\bperson\b/gi },
];

const count = (html: string, pattern: RegExp) => html.match(pattern)?.length ?? 0;

/** ชื่อโครงที่หายไป — ว่าง = ครบดี เอาผลจาก AI ไปใช้ได้ */
export function missingStructures(before: string, after: string): string[] {
  return KEEP_PATTERNS.filter((k) => count(after, k.pattern) < count(before, k.pattern)).map(
    (k) => k.name,
  );
}

/**
 * ตัด style ที่ไม่ใช่ "ขนาดไอคอน PDF" ออกจากเนื้อหา — ใช้กับทุกทางที่บันทึกเนื้อหา
 *
 * ตัวกรองเต็ม (cleanPageHtml) ทำงานเฉพาะตอน AI จัดรูปแบบ ส่วนการบันทึกปกติไม่ได้กรอง
 * เพราะเนื้อหาเป็น HTML ที่เจ้าหน้าที่ตั้งใจพิมพ์เอง แต่ style เป็นคนละเรื่อง —
 * เปิดทิ้งไว้เท่ากับยอมให้แปะ CSS อะไรก็ได้ลงหน้าเว็บจริง (ลอยทับทั้งจอ ซ่อนของ ฯลฯ)
 * จึงยอมให้เหลือได้แค่รูปแบบเดียวคือ --pdf-size ที่ระบบเป็นคนใส่ให้เอง
 */
export function limitInlineStyles(html: string): string {
  return html.replace(/\sstyle\s*=\s*("([^"]*)"|'([^']*)')/gi, (whole, _q, dq, sq) => {
    const value = (dq ?? sq ?? "") as string;
    const size = /^\s*--pdf-size:\s*(\d{1,3})px\s*;?\s*$/.exec(value);
    return size ? ` style="--pdf-size:${size[1]}px"` : "";
  });
}
