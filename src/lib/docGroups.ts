/**
 * กลุ่มหน้าที่อัปไฟล์ผ่าน "การ์ดอัปโหลดเอกสาร" (DocUploadCard) แทนตัวแก้เนื้อหา
 *
 * เจ้าของเว็บสั่ง 17–20 ธ.ค. 2569 · หน้าในกลุ่มเห็นการ์ดบนสุดของหน้าแก้ไข และส่วน "เนื้อหาในหน้า"
 * พับเป็นปุ่มขั้นสูงท้ายหน้า (`foldContent`) — ตรรกะล้วน ไม่แตะฐาน
 *
 * | กลุ่ม | หน้ารวม | หน้าประเภท (ตารางเอกสาร) |
 * |---|---|---|
 * | ดาวน์โหลดเอกสาร | `downloads` | `downloads/*` |
 * | ระเบียบสหกรณ์ | `regulations` | `about/regulations/*` |
 * | รายการย่อแสดงสินทรัพย์ | — | `assets-report` (หน้าเดียว ไม่มีให้เลือกประเภท) |
 *
 * ⚠️ หน้าประเภทต้องมีไอคอน PDF ในเนื้อหา (`pdf-icon`) ถึงจะขึ้นเป็นตัวเลือก
 * · แท็บ E-Book (พ.ร.บ. · ข้อบังคับ) บนหน้า `regulations` ไม่ใช่ตาราง การ์ดไม่แตะ — เปลี่ยนไฟล์ผ่านปุ่มขั้นสูง
 */

export type DocGroup = {
  /** หัวการ์ด */
  title: string;
  /** หน้ารวมที่ลิงก์ไปหน้าประเภท · null = กลุ่มนี้มีหน้าเดียว */
  hub: string | null;
  /** หน้าประเภทใต้ที่อยู่นี้ · หรือ slug ตรงตัวเมื่อ exact */
  prefix: string;
  exact?: boolean;
};

export const DOC_GROUPS: DocGroup[] = [
  { title: "อัปโหลดเอกสารดาวน์โหลด", hub: "downloads", prefix: "downloads/" },
  { title: "อัปโหลดระเบียบสหกรณ์", hub: "regulations", prefix: "about/regulations/" },
  { title: "อัปโหลดรายการย่อแสดงสินทรัพย์", hub: null, prefix: "assets-report", exact: true },
];

/** หน้านี้เป็นหน้าประเภทของกลุ่มไหน (มีตารางเอกสารของตัวเอง) */
export const isMemberOf = (g: DocGroup, slug: string) => (g.exact ? slug === g.prefix : slug.startsWith(g.prefix));

/** กลุ่มของหน้านี้ — เป็นหน้ารวมหรือหน้าประเภทก็ได้ · null = ไม่อยู่กลุ่มไหน */
export function docGroupOf(slug: string): { group: DocGroup; isHub: boolean } | null {
  for (const group of DOC_GROUPS) {
    if (group.hub === slug) return { group, isHub: true };
    if (isMemberOf(group, slug)) return { group, isHub: false };
  }
  return null;
}

/** เงื่อนไข Prisma ของหน้าประเภทในกลุ่ม */
export const memberWhere = (g: DocGroup) => ({
  slug: g.exact ? g.prefix : { startsWith: g.prefix },
  body: { contains: "pdf-icon" },
});
