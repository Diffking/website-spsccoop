"use client";

import { createContext, useContext } from "react";

/**
 * สิทธิ์ของคนที่เปิดหลังบ้านอยู่ ส่งลงไปให้ทุกคอมโพเนนต์โดยไม่ต้องไล่ส่ง prop
 *
 * ตอนนี้มีเรื่องเดียว: ลบได้ไหม (เฉพาะ ADMIN · เจ้าของเว็บสั่ง 20 ธ.ค. 2569)
 * คนอื่นไม่เห็นปุ่มลบ ใช้ปุ่มซ่อน/ปิดการเผยแพร่แทน · สวมมุมมองคนอื่น = เห็นแบบคนนั้น
 * ⚠️ แค่ซ่อนปุ่ม — ด่านจริงคือ `denyDelete()` ใน API
 */
const CanDelete = createContext(false);

export function AdminCapsProvider({ canDelete, children }: { canDelete: boolean; children: React.ReactNode }) {
  return <CanDelete.Provider value={canDelete}>{children}</CanDelete.Provider>;
}

export const useCanDelete = () => useContext(CanDelete);
