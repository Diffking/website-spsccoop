import { NextResponse } from "next/server";
import { requireWrite } from "@/lib/apiAuth";
import { db } from "@/lib/db";

/**
 * รับทราบ / ยกเลิกรับทราบ ช่องโหว่ — ADMIN เท่านั้น · body = { id, ack, note }
 *
 * รับทราบต้องเขียนเหตุผลเสมอ (เช่น "ใช้แค่ตอน migrate ไม่รับข้อมูลจากคนนอก")
 * ไม่งั้นปุ่มนี้กลายเป็นปุ่มปิดแถบแดงเฉย ๆ แล้วไม่มีใครรู้ว่าทำไมถึงปล่อยไว้
 */
export async function PUT(request: Request) {
  const auth = await requireWrite();
  if (auth instanceof NextResponse) return auth;
  if (auth.user.role !== "ADMIN") return NextResponse.json({ error: "เฉพาะผู้ดูแลระบบ" }, { status: 403 });

  const body = (await request.json().catch(() => ({}))) as { id?: unknown; ack?: unknown; note?: unknown };
  const id = typeof body.id === "string" ? body.id : "";
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
  const row = id ? await db.vulnFinding.findUnique({ where: { id }, select: { id: true } }) : null;
  if (!row) return NextResponse.json({ error: "ไม่พบรายการนี้" }, { status: 404 });

  if (body.ack === true) {
    if (note.length < 5) return NextResponse.json({ error: "เขียนเหตุผลที่รับทราบอย่างน้อย 5 ตัวอักษร" }, { status: 400 });
    const item = await db.vulnFinding.update({
      where: { id },
      data: { ackBy: auth.user.name, ackAt: new Date(), ackNote: note },
    });
    return NextResponse.json({ ok: true, item });
  }

  const item = await db.vulnFinding.update({ where: { id }, data: { ackBy: null, ackAt: null, ackNote: null } });
  return NextResponse.json({ ok: true, item });
}
