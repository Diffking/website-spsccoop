import { NextResponse } from "next/server";
import { runVulnScan } from "@/lib/vulnScan";

/**
 * ตัวตั้งเวลาเรียกที่นี่ — service `holiday-sync` ใน docker-compose.yml (ทุก 6 ชม.)
 *
 * อยู่นอก /api/admin ตั้งใจ (หลักเดียวกับ /api/holidays/sync) — ตัวตั้งเวลาเรียกผ่าน `web:3000`
 * ซึ่งไม่ใช่โดเมนหลังบ้าน · ด่านจึงเป็นโทเคน `HOLIDAY_SYNC_TOKEN` (หรือ `SECURITY_SCAN_TOKEN`)
 * ไม่ตั้งโทเคน = ตอบ 404 เหมือนไม่มีเส้นทางนี้
 *
 * คำตอบ `"new":0` = ไม่มีอะไรใหม่ ตัวตั้งเวลาเงียบ · พลาดตอบ `"error"` ให้ตัวตั้งเวลาลองใหม่
 * (ยิงแค่ OSV / npm / nodejs.org ไม่แตะโฮสต์ spsccoop.com — ลองซ้ำได้ปลอดภัย)
 */
export async function POST(request: Request) {
  const expected = (process.env.SECURITY_SCAN_TOKEN || process.env.HOLIDAY_SYNC_TOKEN || "").trim();
  if (!expected) return NextResponse.json({ error: "ไม่พบเส้นทางนี้" }, { status: 404 });
  if ((request.headers.get("x-sync-token") ?? "") !== expected) {
    return NextResponse.json({ error: "โทเคนไม่ถูกต้อง" }, { status: 401 });
  }

  const state = await runVulnScan();
  if (!state.ok) return NextResponse.json({ error: state.error ?? "ตรวจไม่สำเร็จ" }, { status: 502 });
  return NextResponse.json({ new: state.added ?? 0, resolved: state.resolved ?? 0, packages: state.packages });
}
