import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { currentUser } from "@/lib/auth";
import { ADMIN_HOME, canPage, filterPages } from "@/lib/permissions";
import { db } from "@/lib/db";
import { AI_READY } from "@/lib/ai";
import PageEditor from "@/components/admin/PageEditor";
import DocUploadCard from "@/components/admin/DocUploadCard";
import { pageFolder } from "@/lib/assetFolders";
import { usedCategories } from "@/lib/pageGroups";
import { docGroupOf, memberWhere } from "@/lib/docGroups";

export default async function EditPagePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login/");

  const { id } = await params;
  // ค่าที่ผู้ใช้เลือกไว้ครั้งก่อน — สวิตช์ AI ไม่เคยเลือก ถือว่าเปิด · โหมดแก้ไขเริ่มที่ EditUI
  const jar = await cookies();
  const aiFormatDefault = jar.get("spsc_page_ai_format")?.value !== "0";
  // เคยมีแท็บ "ดูตัวอย่าง" ที่เอาออกแล้ว — คนที่เลือกค้างไว้ให้กลับมาที่ EditUI
  const modeDefault = jar.get("spsc_page_edit_mode")?.value === "code" ? "code" : "ui";
  const page = await db.page.findUnique({ where: { id } });
  if (!page) notFound();
  // หน้านี้อยู่หมวดของคนอื่น — เด้งกลับ ไม่ต้องบอกว่ามีหน้านี้อยู่
  if (!canPage(user, page)) redirect(ADMIN_HOME);

  // หมวดที่หน้าอื่นใช้อยู่ — ให้เลือกซ้ำได้ จะได้ไม่มีหมวดชื่อคล้ายกันแต่สะกดต่างกัน
  const others = await db.page
    .findMany({ select: { slug: true, category: true } })
    .catch(() => []);

  // หน้าที่อัปไฟล์ผ่านการ์ดอัปโหลด (src/lib/docGroups.ts) — วางการ์ดไว้บนสุด เห็นทันทีไม่ว่าเปิดแท็บไหนอยู่
  // หน้ารวมต้องมีด้วย — เจ้าหน้าที่ทำงานจากหน้านี้ (เคยแนบ PDF ลงหน้ารวมแทนหน้าประเภท 15 ธ.ค. 2569)
  const docGroup = docGroupOf(page.slug);
  const isDocPage = !!docGroup && !docGroup.isHub && page.body.includes("pdf-icon");
  const isDocHub = !!docGroup && docGroup.isHub;
  const docPages = docGroup && (isDocPage || isDocHub)
    ? filterPages(
        user,
        await db.page.findMany({
          where: memberWhere(docGroup.group),
          orderBy: { slug: "asc" },
          select: { id: true, slug: true, title: true, body: true, category: true, assetFolder: true },
        }),
      ).map((p) => ({ id: p.id, slug: p.slug, title: p.title, body: p.body, folder: p.assetFolder ?? pageFolder(p.slug) }))
    : [];

  return (
    <>
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-3">
          <Link href="/admin/pages/" className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100">
            <ChevronLeft className="h-5 w-5" />
          </Link>
          <p className="truncate font-semibold text-gray-800">{page.title}</p>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-5">
        {(isDocPage || isDocHub) && (
          <DocUploadCard
            title={docGroup?.group.title}
            pages={docPages}
            initialId={isDocPage ? page.id : undefined}
            inEditor
          />
        )}
        <PageEditor
          page={{
            id: page.id,
            slug: page.slug,
            title: page.title,
            body: page.body,
            published: page.published,
            updating: page.updating,
            updatingNote: page.updatingNote ?? "",
            // หน้าเก่าที่สร้างก่อนมีช่องนี้ ยังไม่มีค่าในฐาน — คำนวณจาก slug ให้ไปก่อน
            assetFolder: page.assetFolder ?? pageFolder(page.slug),
            category: page.category ?? "",
          }}
          categories={usedCategories(filterPages(user, others))}
          aiReady={AI_READY}
          aiFormatDefault={aiFormatDefault}
          modeDefault={modeDefault}
          // ไม่มีหน้าประเภทที่คนนี้แก้ได้ = ไม่มีการ์ด → ห้ามพับตัวแก้เนื้อหา ไม่งั้นแก้หน้านี้ไม่ได้เลย
          foldContent={(isDocPage || isDocHub) && docPages.length > 0}
        />
      </main>
    </>
  );
}
