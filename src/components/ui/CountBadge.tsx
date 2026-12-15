/**
 * ป้ายจำนวนรายการท้ายปุ่มเลือกกลุ่ม (หน้าสวัสดิการ · อัตราดอกเบี้ย)
 *
 * ของเดิมเป็นแค่ตัวเลขจาง ๆ ไม่มีพื้น อ่านแล้วเหมือนตัวเลขพิมพ์ติดท้ายชื่อ
 * ("ภายใน 30 วัน1") · ทำเป็นวงกลมมีพื้นแยกจากชื่อให้เห็นว่าเป็นตัวนับ
 *
 * - ปุ่มที่เลือกอยู่ (พื้นสีทึบ ตัวขาว) → พื้นขาวโปร่ง ตัวขาว
 * - ปุ่มที่ไม่ได้เลือก (พื้นเทา) → พื้นขาว มีเส้นขอบ ตัวเทาเข้ม
 *
 * `min-w-5` + `px-1.5` ให้เลขหลักเดียวเป็นวงกลม หลักสองเป็นแคปซูล ไม่ล้นวง
 * ข้อความ "รายการ" ซ่อนไว้ให้โปรแกรมอ่านหน้าจอ ไม่ให้อ่านแค่ "สาม"
 */
export default function CountBadge({ n, active }: { n: number; active: boolean }) {
  return (
    <span
      className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-semibold leading-none tabular-nums ${
        active ? "bg-white/25 text-white" : "bg-white text-gray-700 ring-1 ring-gray-300"
      }`}
    >
      {n}
      <span className="sr-only"> รายการ</span>
    </span>
  );
}
