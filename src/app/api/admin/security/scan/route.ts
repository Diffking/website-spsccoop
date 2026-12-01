import { NextResponse } from "next/server";
import { requireWrite } from "@/lib/apiAuth";
import { runVulnScan } from "@/lib/vulnScan";

/** ปุ่ม "ตรวจเดี๋ยวนี้" ในหน้าความปลอดภัย — ADMIN เท่านั้น */
export async function POST() {
  const auth = await requireWrite();
  if (auth instanceof NextResponse) return auth;
  if (auth.user.role !== "ADMIN") return NextResponse.json({ error: "เฉพาะผู้ดูแลระบบ" }, { status: 403 });

  const state = await runVulnScan();
  return NextResponse.json(state, { status: state.ok ? 200 : 502 });
}
