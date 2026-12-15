/**
 * ป้ายจำนวนรายการ ลอยเกาะมุมขวาบนของปุ่มเลือกกลุ่ม (หน้าสวัสดิการ · อัตราดอกเบี้ย)
 *
 * ของเดิมเป็นตัวเลขจาง ๆ ติดท้ายชื่อ อ่านแล้วเหมือน "ภายใน 30 วัน1"
 * เจ้าของเว็บขอให้เป็นแบบป้ายแจ้งเตือน (notification badge) และส่งภาพตัวอย่างมา
 * 15 ธ.ค. 2569: **พื้นแดงอมชมพู ตัวขาว สีเดียวกันทุกปุ่ม** · เกิน 99 ขึ้น "99+"
 *
 * ⚠️ ปุ่มที่ครอบต้องเป็น `relative` · และแถวปุ่มต้องเว้นที่ด้านบน/ระหว่างปุ่มไว้
 *    ไม่งั้นป้ายไปทับปุ่มข้างเคียงหรือโดนตัดขอบ
 *
 * - `min-w-5` + `px-1.5` → เลขหลักเดียวเป็นวงกลม หลายหลักเป็นแคปซูล ("12" · "99+")
 * - ขอบขาว 2px แยกป้ายออกจากตัวปุ่มให้เห็นว่าลอยอยู่
 * - ข้อความ "รายการ" ซ่อนไว้ให้โปรแกรมอ่านหน้าจอ ไม่ให้อ่านแค่ "สาม"
 */
export default function CountBadge({ n }: { n: number }) {
  return (
    <span className="pointer-events-none absolute -right-2 -top-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[11px] font-bold leading-none text-white tabular-nums shadow-sm ring-2 ring-white">
      {n > 99 ? "99+" : n}
      <span className="sr-only"> รายการ</span>
    </span>
  );
}
