"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlertOctagon, AlertTriangle } from "lucide-react";

/**
 * แถบแจ้งเตือนช่องโหว่ — ขึ้นทุกหน้าหลังบ้าน เฉพาะ ADMIN (ไม่ขึ้นตอนสวมมุมมองคนอื่น)
 *
 * แดง = มีช่องโหว่ระดับสูง/วิกฤตที่ยังไม่มีใครรับทราบ · เหลือง = ตัวตรวจเงียบไปเกิน 3 วัน
 * (ตรวจไม่ได้ ≠ ปลอดภัย) · ปิดเองไม่ได้ ต้องแก้หรือกด "รับทราบ" พร้อมเหตุผลในหน้าความปลอดภัย
 */
export default function VulnBanner({ urgent, stale }: { urgent: number; stale: boolean }) {
  const pathname = usePathname();
  // อยู่หน้าความปลอดภัยแล้ว รายการอยู่ข้างล่างนิดเดียว ไม่ต้องบังจอซ้ำ
  if (pathname?.startsWith("/admin/security")) return null;

  if (urgent > 0) {
    return (
      <div className="border-b border-red-200 bg-red-50 px-4 py-2.5">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-2 text-sm">
          <AlertOctagon className="h-4 w-4 shrink-0 text-red-600" />
          <p className="min-w-0 flex-1 text-red-900">
            <b>พบช่องโหว่ระดับสูง {urgent} รายการ</b> ในแพ็กเกจที่เว็บรันอยู่ — ดูวิธีแก้ หรือประเมินแล้วกดรับทราบ
          </p>
          <Link
            href="/admin/security/"
            className="inline-flex shrink-0 items-center rounded-lg bg-red-600 px-3 py-1.5 font-medium text-white transition hover:bg-red-700"
          >
            ดูรายละเอียด
          </Link>
        </div>
      </div>
    );
  }
  if (stale) {
    return (
      <div className="border-b border-amber-200 bg-amber-50 px-4 py-2">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <p className="min-w-0 flex-1 text-amber-900">ตัวตรวจช่องโหว่ไม่ได้ตรวจสำเร็จมาเกิน 3 วัน — ผลที่เห็นอาจไม่ทันสมัย</p>
          <Link href="/admin/security/" className="shrink-0 font-medium text-amber-800 underline-offset-2 hover:underline">
            ตรวจเดี๋ยวนี้
          </Link>
        </div>
      </div>
    );
  }
  return null;
}
