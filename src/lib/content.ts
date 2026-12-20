import { db } from "@/lib/db";
import { getTickerSettings } from "@/lib/settings";
import { announcementLine, KINDS, type Kind } from "@/lib/announcementKinds";
import { localAsset } from "@/lib/assetFallback";
import { slideLiveAt } from "@/lib/slideWindow";
import { repairStructure } from "@/lib/htmlStructure";
import { readWelfare } from "@/lib/welfareGroups";
import { stripHiddenRows } from "@/lib/tableFiles";
import type { CalendarEvent } from "@/data/home";

/**
 * เนื้อหาหน้าแรกที่เป็น "รายการ" — ข่าววิ่งกับประกาศ ที่แก้ได้จากหลังบ้าน /admin/home
 *
 * ทุกฟังก์ชันกลืน error แล้วคืนลิสต์ว่างแทน เพราะหน้าแรกเรียกใช้ทั้งหมดนี้ —
 * ฐานสะดุดทีต้องไม่ทำให้ทั้งหน้าพัง (เหมือน getSetting ใน settings.ts)
 */

export type AnnouncementItem = {
  id: string;
  number: string;
  title: string;
  kind: Kind;
  /** ป้ายพิเศษหน้าหัวข้อ เช่น "ด่วน" — null = ไม่ติดป้าย */
  badge: string | null;
  /** ซ่อนเลขที่บนหน้าเว็บ */
  hideNumber: boolean;
  /** วันที่แบบไทยพร้อมแสดงผล เช่น "30 มิ.ย. 2569" — แปลงฝั่งเซิร์ฟเวอร์กัน hydration ไม่ตรง */
  date: string;
  href: string;
};

const thaiDate = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Bangkok",
});

export async function getTickerItems(): Promise<string[]> {
  try {
    const rows = await db.newsTicker.findMany({
      where: { published: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    });
    return rows.map((r) => r.text);
  } catch (error) {
    console.error("อ่านข่าววิ่งไม่ได้:", error);
    return [];
  }
}

export type TickerEntry = {
  text: string;
  /** ไฟล์ประกาศ ถ้ามี — กดจากข่าววิ่งไปอ่านฉบับเต็มได้เลย */
  href: string | null;
  /** คำบนป้ายหน้าข้อความ เช่น New — null = ไม่ติดป้าย */
  badge: string | null;
  /** หมวดของประกาศ — ใช้เลือกสีป้าย · null = ข้อความที่พิมพ์เองไม่ได้มาจากประกาศ */
  kind: Kind | null;
};

/** ดึงกี่เรื่องต่อหมวดได้มากสุด — กันตั้งเลขเยอะจนข่าววิ่งครบรอบเป็นสิบนาที */
export const TICKER_MAX_PER_KIND = 20;

/**
 * ข้อความที่จะวิ่งจริง = ประกาศล่าสุดที่ดึงมาเอง + ข้อความที่พิมพ์เพิ่มไว้เอง (ถ้ามี)
 *
 * ดึงแยกหมวด หมวดละไม่เกิน perKind เรื่อง แล้ววิ่งเรียงทีละหมวด
 * (ประกาศ → จดหมายข่าว → รายงานกิจการ) เดิมดึงรวมกันเป็นชุดเดียว
 * ประกาศซึ่งออกถี่กว่ามากจึงกินโควตาไปเกือบหมด อีกสองหมวดแทบไม่ได้ขึ้นเลย
 *
 * ป้าย "New" ให้เฉพาะรายการต้น ๆ ของแต่ละหมวด (ตั้งจำนวนแยกหมวดได้ที่ /admin/home/ticker)
 * เอาประกาศขึ้นก่อนข้อความที่พิมพ์เอง เพราะป้ายต้องหมายถึงเรื่องที่ใหม่จริง
 * ไม่ใช่ข้อความประจำที่ปักไว้นาน ๆ
 */
export async function getTickerEntries(): Promise<TickerEntry[]> {
  const settings = await getTickerSettings();
  const label = settings.badgeText.trim();
  const perKind = Math.max(1, Math.min(TICKER_MAX_PER_KIND, settings.perKind));

  const auto: TickerEntry[] = [];

  if (settings.auto) {
    for (const kind of KINDS) {
      const rows = await getAnnouncements(perKind, kind);
      const quota = settings.badgeCounts[kind] ?? 0;

      rows.forEach((a, i) => {
        auto.push({
          text: announcementLine(a.kind, a.number, a.title, a.hideNumber),
          href: a.href && a.href !== "#" ? a.href : null,
          badge: label && i < quota ? label : null,
          kind: a.kind,
        });
      });
    }
  }

  const manual: TickerEntry[] = (await getTickerItems()).map((text) => ({
    text,
    href: null,
    badge: null,
    kind: null,
  }));

  return [...auto, ...manual];
}

/**
 * วันหยุดสหกรณ์ของ "วันนี้" — ป้ายบนหัวเว็บใช้บอกว่าวันนี้ปิดทำการ
 * คืนชื่อวันหยุด หรือ null ถ้าวันนี้ทำการปกติ (ฐานล่มก็คืน null ไม่ทำให้หัวเว็บพัง)
 */
export async function getHolidayToday(): Promise<string | null> {
  try {
    const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
    const from = new Date(`${ymd}T00:00:00+07:00`);
    const to = new Date(from.getTime() + 24 * 3_600_000);

    const row = await db.holiday.findFirst({
      where: { published: true, date: { gte: from, lt: to } },
      select: { title: true },
    });
    return row?.title ?? null;
  } catch (error) {
    console.error("อ่านวันหยุดวันนี้ไม่ได้:", error);
    return null;
  }
}

/**
 * วันหยุดสหกรณ์ของ "เดือนนี้" สำหรับปฏิทินหน้าแรก (ปฏิทินแสดงทีละเดือน)
 * ตัดเดือนตามเวลาไทย ไม่ใช่ UTC ไม่งั้นต้นเดือน/ปลายเดือนจะคลาดไปหนึ่งวัน
 */
export async function getHolidayEvents(): Promise<CalendarEvent[]> {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Bangkok",
      year: "numeric",
      month: "2-digit",
    }).format(new Date());
    const [year, month] = parts.split("-").map(Number);

    const from = new Date(`${parts}-01T00:00:00+07:00`);
    const to = new Date(Date.UTC(year, month, 1) - 7 * 3_600_000);

    const rows = await db.holiday.findMany({
      where: { published: true, date: { gte: from, lt: to } },
      orderBy: { date: "asc" },
    });

    const dayOf = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", day: "numeric" });

    return rows.map((r) => ({
      day: Number(dayOf.format(r.date)),
      type: "holiday" as const,
      title: r.title,
      place: r.note ?? undefined,
    }));
  } catch (error) {
    console.error("อ่านวันหยุดไม่ได้:", error);
    return [];
  }
}

export type SlideItem = {
  id: string;
  src: string;
  title: string;
  desc: string;
  href: string;
  /** ช่วงที่ให้แสดง (มิลลิวินาที) — null = ไม่จำกัด · เบราว์เซอร์ใช้กรองเองตามเวลาจริง */
  startsAt: number | null;
  endsAt: number | null;
  /** แสดงอยู่ ณ ตอนสร้างหน้า — ใช้ตอนวาดครั้งแรกให้ตรงกับ HTML ที่เซิร์ฟเวอร์ส่งมา */
  live: boolean;
};

/**
 * สไลด์ที่จะเริ่มภายในกี่วันข้างหน้า ให้ติดไปกับหน้าล่วงหน้าเลย
 *
 * ⚠️ เหตุผล: หน้าที่ www.spsccoop.com เสิร์ฟตอนเครื่องสำนักงานหลับคือ "สำเนา" ที่อุ่นไว้
 * ถ้าเลือกสไลด์ตามวันที่ตอนสร้างหน้าอย่างเดียว เครื่องหลับข้ามเที่ยงคืนแล้วสไลด์วันใหม่
 * จะไม่ขึ้น (เจอจริง 1 ต.ค. 2569) · ส่งไปทั้งช่วงแล้วให้เบราว์เซอร์กรองเองตามเวลาจริง
 * สำเนาเก่าก็ยังเปลี่ยนสไลด์ตรงเวลา — หลักเดียวกับหน้าวันสำคัญ (src/content/splash.ts)
 * 7 วัน = ครอบเสาร์อาทิตย์กับวันหยุดยาวที่เครื่องปิดได้สบาย
 */
const SLIDE_LOOKAHEAD_MS = 7 * 24 * 3_600_000;

/**
 * ⚠️ endsAt ในฐานคือ "เที่ยงคืนต้นวัน" ของวันสุดท้าย (parseDay ใน /api/admin/slides)
 * แต่หลังบ้านโชว์ว่า "แสดงถึง <วันนั้น>" = แสดงทั้งวันนั้น · เดิมหน้าเว็บตัดทิ้งตั้งแต่เที่ยงคืน
 * สไลด์เลยหายก่อนกำหนดหนึ่งวันเต็ม (เจอจริง 1 ต.ค. 2569 สไลด์ปิดบัญชี "แสดงถึง 1 ต.ค." หายตั้งแต่ตี 0)
 * → ให้แสดงถึงสิ้นวันนั้น (เที่ยงคืนต้นวันถัดไป ลบ 1 มิลลิวินาที)
 */
const DAY_MS = 24 * 3_600_000;

/**
 * แบนเนอร์สไลด์หน้าแรก — คืนลิสต์ว่างถ้ายังไม่มีในฐาน
 * (หน้าแรกจะใช้ภาพชุดเดิมที่ติดมากับโค้ดแทน จะได้ไม่มีช่องว่างคาหน้า)
 */
export async function getSlides(): Promise<SlideItem[]> {
  try {
    // ข่าวที่เลยวันสิ้นสุดแล้วไม่ส่งไปเลย — หายเองไม่ต้องมาคอยลบ
    // ส่วนที่ยังไม่ถึงวันเริ่ม ส่งไปล่วงหน้า (ดู SLIDE_LOOKAHEAD_MS)
    const now = new Date();
    const rows = await db.slide.findMany({
      where: {
        published: true,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: new Date(now.getTime() + SLIDE_LOOKAHEAD_MS) } }] },
          { OR: [{ endsAt: null }, { endsAt: { gt: new Date(now.getTime() - DAY_MS) } }] },
        ],
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    return rows.map((r) => {
      const startsAt = r.startsAt?.getTime() ?? null;
      const endsAt = r.endsAt ? r.endsAt.getTime() + DAY_MS - 1 : null;
      return {
        id: r.id,
        src: localAsset(r.imageUrl),
        title: r.title,
        desc: r.caption ?? "",
        href: r.href ?? "#",
        startsAt,
        endsAt,
        live: slideLiveAt({ startsAt, endsAt }, now.getTime()),
      };
    });
  } catch (error) {
    console.error("อ่านแบนเนอร์สไลด์ไม่ได้:", error);
    return [];
  }
}

/** ไม่ระบุ kind = เอาทุกหมวดปนกัน (ข่าววิ่งใช้แบบนั้น) */
export async function getAnnouncements(
  take = 20,
  kind?: Kind,
  /** รวมประกาศที่จัดเก็บเข้าคลังปีบัญชีแล้วด้วย (หลังบ้านใช้เลือกลิงก์) — หน้าเว็บไม่รวม */
  opts: { includeArchived?: boolean } = {},
): Promise<AnnouncementItem[]> {
  try {
    const rows = await db.announcement.findMany({
      where: {
        published: true,
        ...(kind ? { kind } : {}),
        // จัดเก็บเข้าคลังแล้ว = ไม่ขึ้นหน้าแรก/หน้ารวม/ข่าววิ่ง ไปอยู่ที่ /news/archive/<ปี>/
        ...(opts.includeArchived ? {} : { archiveYear: null }),
      },
      // ลำดับที่จัดเองมาก่อน · ตัวที่ยังไม่เคยจัด (0) เรียงตามวันที่ใหม่ไปเก่า
      orderBy: [{ sortOrder: "asc" }, { publishedAt: "desc" }],
      take,
    });
    return rows.map((r) => ({
      id: r.id,
      number: r.number,
      title: r.title,
      kind: r.kind as Kind,
      badge: r.badge?.trim() || null,
      hideNumber: r.hideNumber,
      date: thaiDate.format(r.publishedAt),
      // ยังไม่มีหน้ารายละเอียดประกาศ — ถ้าไม่มีไฟล์แนบก็ยังไม่ต้องลิงก์ไปไหน
      href: localAsset(r.fileUrl) || "#",
    }));
  } catch (error) {
    console.error("อ่านประกาศไม่ได้:", error);
    return [];
  }
}

/**
 * ชื่อสวัสดิการ + กำหนดยื่นเอกสาร — เอาไปโชว์ในการ์ดอัตราดอกเบี้ยบนหน้าแรก
 *
 * ⚠️ อ่านจากหน้า /welfare/ ตัวจริง ไม่ได้พิมพ์ซ้ำไว้ในโค้ด — เจ้าหน้าที่แก้ตารางในหน้านั้น
 * แล้วหน้าแรกเปลี่ยนตามเอง ไม่มีทางที่สองที่จะไม่ตรงกัน (สวัสดิการเปลี่ยนตามประกาศทุกปี)
 *
 * เอาแค่ชื่อกับกำหนดยื่น เพราะเงื่อนไขการจ่ายยาวมาก ใส่ในการ์ดเล็กไม่ไหว —
 * อยากอ่านเต็มให้กดลิงก์ท้ายการ์ดไปหน้า /welfare/
 */
export async function getWelfareBrief(): Promise<{ label: string; note: string }[]> {
  try {
    const page = await db.page.findUnique({
      where: { slug: "welfare" },
      select: { body: true, published: true, updating: true },
    });
    // หน้าสวัสดิการปิดเพื่ออัปเดตอยู่ = หน้าแรกก็ไม่ควรโชว์ข้อมูลเก่าที่สรุปจากหน้านั้น
    if (!page?.published || page.updating) return [];

    const read = readWelfare(repairStructure(stripHiddenRows(page.body)));
    if (!read) return [];

    return read.groups.flatMap((g) => {
      // กลุ่มที่มีจำนวนวันชัด ๆ ใช้ชื่อกลุ่มได้เลย: "เกณฑ์กำหนดภายใน 30 วัน" → "ภายใน 30 วัน"
      const timed = g.label.includes("ภายใน");
      return g.items.map((item) => ({
        label: item.name,
        /*
          กลุ่ม "ไม่กำหนดระยะเวลา" ไม่ได้แปลว่ายื่นเมื่อไหร่ก็ได้ — ทุกอันมีเกณฑ์ของมัน
          (ตามประกาศสหกรณ์ · ตามระเบียบ · ตามแบบฟอร์มสหกรณ์ ฯลฯ) เจ้าของเว็บทักไว้
          22 ส.ค. 2026 · จึงยกข้อความจริงจากช่อง "การยื่นเอกสาร" มาแสดงตรง ๆ
          ไม่ตัดต่อเอง ยาวเกินช่องก็ให้ตัดด้วย … แล้วเอาเมาส์ชี้อ่านเต็ม
        */
        note: timed ? g.label.replace(/^เกณฑ์กำหนด/, "") : item.doc.join(" "),
      }));
    });
  } catch (error) {
    console.error("อ่านสวัสดิการไม่ได้:", error);
    return [];
  }
}

/** ปีบัญชีที่มีประกาศจัดเก็บไว้ (ใหม่ → เก่า) — ลิงก์ "ประกาศปีบัญชี …" ใต้รายการประกาศ */
export async function getArchiveYears(): Promise<number[]> {
  const rows = await db.announcement
    .findMany({
      where: { published: true, archiveYear: { not: null } },
      select: { archiveYear: true },
      distinct: ["archiveYear"],
    })
    .catch(() => []);
  return rows.map((r) => r.archiveYear as number).sort((a, b) => b - a);
}

/** เลขลำดับหน้าเครื่องหมาย / — "30/2569" → 30 · อ่านไม่ออก = 0 */
const numberOrder = (n: string) => Number.parseInt(n, 10) || 0;

/** ประกาศในคลังปีบัญชีหนึ่ง — เรียงตามเลขที่ ใหม่ → เก่า */
export async function getArchivedAnnouncements(year: number): Promise<AnnouncementItem[]> {
  const rows = await db.announcement
    .findMany({ where: { published: true, archiveYear: year }, orderBy: { publishedAt: "desc" } })
    .catch(() => []);
  return rows
    .sort((a, b) => numberOrder(b.number) - numberOrder(a.number) || b.publishedAt.getTime() - a.publishedAt.getTime())
    .map((r) => ({
      id: r.id,
      number: r.number,
      title: r.title,
      kind: r.kind as Kind,
      badge: r.badge?.trim() || null,
      hideNumber: r.hideNumber,
      date: thaiDate.format(r.publishedAt),
      href: localAsset(r.fileUrl) || "#",
    }));
}
