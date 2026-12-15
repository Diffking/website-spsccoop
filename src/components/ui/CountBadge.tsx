/**
 * ป้ายจำนวนรายการ ลอยเกาะมุมขวาบนของปุ่มเลือกกลุ่ม (หน้าสวัสดิการ · อัตราดอกเบี้ย)
 *
 * ของเดิมเป็นตัวเลขจาง ๆ ติดท้ายชื่อ อ่านแล้วเหมือน "ภายใน 30 วัน1"
 * เจ้าของเว็บขอให้ยกขึ้นเป็นป้ายแจ้งเตือนแบบลอยมุม (15 ธ.ค. 2569)
 *
 * ⚠️ ปุ่มที่ครอบต้องเป็น `relative` · และแถวปุ่มต้องเว้นที่ด้านบน/ระหว่างปุ่มไว้
 *    ไม่งั้นป้ายไปทับปุ่มข้างเคียงหรือโดนตัดขอบ
 *
 * - ปุ่มที่เลือกอยู่ → พื้นขาว ตัวเลขสีเดียวกับกลุ่ม (`tone`)
 * - ปุ่มที่ไม่ได้เลือก → พื้นเทาเข้ม ตัวขาว
 * - ขอบขาว 2px ทั้งคู่ แยกป้ายออกจากตัวปุ่มให้เห็นว่าลอยอยู่
 *
 * ข้อความ "รายการ" ซ่อนไว้ให้โปรแกรมอ่านหน้าจอ ไม่ให้อ่านแค่ "สาม"
 */
export default function CountBadge({
  n,
  active,
  tone,
}: {
  n: number;
  active: boolean;
  /** สีตัวเลขตอนปุ่มถูกเลือก — ใช้ `tone.text` ของกลุ่ม */
  tone: string;
}) {
  return (
    <span
      className={`pointer-events-none absolute -right-2 -top-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold leading-none tabular-nums shadow ring-2 ring-white transition ${
        active ? `bg-white ${tone}` : "bg-gray-500 text-white"
      }`}
    >
      {n}
      <span className="sr-only"> รายการ</span>
    </span>
  );
}
