import "server-only";
import type { ReactElement } from "react";
import { AccessGranted, AnswerPosted, Announcement, CourseCompleted, PurchaseReceipt, QuestionReceived, RefundProcessed, StudyReminder } from "@/emails/transactional";
import type { Database } from "@/lib/database.types";
import { formatPrice } from "@/lib/data/catalog";
import { publicEnv } from "@/lib/env";
import { firstName } from "@/lib/format";
import type { adminClient } from "@/lib/supabase/admin";
import { unsubscribeToken } from "./tokens";

type DB = ReturnType<typeof adminClient>;
type Job = Database["public"]["Tables"]["email_outbox"]["Row"];
export type BuiltEmail = { subject: string; react: ReactElement; headers?: Record<string, string> };

/** Thrown when an email can't be built (e.g. its subject was deleted): permanent failure. */
export class Unbuildable extends Error {}

const site = () => publicEnv.siteUrl;
const P = (j: Job) => (j.payload ?? {}) as Record<string, string | number | boolean | null>;

/** Announcement exactly as students get it (admin preview and test send). */
export async function announcementEmail(db: DB, a: { subject: string; body: string; courseId: string | null }, unsubscribeUrl: string): Promise<BuiltEmail> {
  const { data: c } = a.courseId ? await db.from("courses").select("title, slug").eq("id", a.courseId).maybeSingle() : { data: null };
  return {
    subject: a.subject,
    react: <Announcement subject={a.subject} body={a.body} ctaUrl={c ? `${site()}/courses/${c.slug}` : null} ctaLabel={c ? `See ${c.title}` : null} unsubscribeUrl={unsubscribeUrl} />,
  };
}

async function nameOf(db: DB, userId: string | null) {
  if (!userId) return null;
  const { data } = await db.from("profiles").select("full_name").eq("id", userId).maybeSingle();
  return data?.full_name ? firstName(data.full_name) : null;
}
async function setting(db: DB, key: string): Promise<string | null> {
  const { data } = await db.from("app_settings").select("value").eq("key", key).maybeSingle();
  return typeof data?.value === "string" && data.value ? data.value : null;
}

export async function buildEmail(db: DB, job: Job): Promise<BuiltEmail> {
  const p = P(job);
  switch (job.kind) {
    case "purchase_receipt": {
      const { data: o } = await db.from("orders").select("created_at, amount_subtotal_cents, amount_discount_cents, amount_total_cents, currency, promotion_code, stripe_checkout_session_id, courses(title, slug)").eq("id", String(p.order_id)).maybeSingle();
      if (!o?.courses) throw new Unbuildable("order_missing");
      const rows: [string, string][] = [
        ["Course", o.courses.title],
        ["Date", new Date(o.created_at).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "America/New_York" })],
      ];
      if (o.amount_discount_cents > 0) {
        rows.push(["Price", formatPrice(o.amount_subtotal_cents, o.currency)]);
        rows.push([o.promotion_code ? `Discount (${o.promotion_code})` : "Discount", `−${formatPrice(o.amount_discount_cents, o.currency)}`]);
      }
      rows.push(["Total paid", formatPrice(o.amount_total_cents, o.currency)]);
      rows.push(["Reference", o.stripe_checkout_session_id.slice(-12).toUpperCase()]);
      return {
        subject: `You're enrolled: ${o.courses.title}`,
        react: <PurchaseReceipt name={await nameOf(db, job.user_id)} course={o.courses.title} courseUrl={`${site()}/learn/${o.courses.slug}`} rows={rows} supportEmail={await setting(db, "support_email")} />,
      };
    }
    case "access_granted": {
      const { data: c } = await db.from("courses").select("title, slug").eq("id", String(p.course_id)).maybeSingle();
      if (!c) throw new Unbuildable("course_missing");
      return { subject: `${c.title} is in your library`, react: <AccessGranted name={await nameOf(db, job.user_id)} course={c.title} courseUrl={`${site()}/learn/${c.slug}`} /> };
    }
    case "refund_processed": {
      const { data: o } = await db.from("orders").select("currency, courses(title)").eq("id", String(p.order_id)).maybeSingle();
      if (!o?.courses) throw new Unbuildable("order_missing");
      const amount = formatPrice(Number(p.amount_refunded_cents ?? 0), o.currency);
      return { subject: `Your refund for ${o.courses.title}`, react: <RefundProcessed course={o.courses.title} amount={amount} full={p.full === true} libraryUrl={`${site()}/library`} /> };
    }
    case "question_received": {
      const { data: q } = await db.from("questions").select("body, lessons(title, courses(title))").eq("id", String(p.question_id)).maybeSingle();
      if (!q?.lessons) throw new Unbuildable("question_missing");
      return {
        subject: `New question: ${q.lessons.title}`,
        react: <QuestionReceived course={q.lessons.courses?.title ?? ""} lesson={q.lessons.title} body={q.body} inboxUrl={`${site()}/admin/questions`} />,
      };
    }
    case "answer_posted": {
      const [{ data: q }, { data: a }] = await Promise.all([
        db.from("questions").select("body, lesson_id, lessons(title, courses(slug))").eq("id", String(p.question_id)).maybeSingle(),
        db.from("answers").select("body, author_label").eq("id", String(p.answer_id)).maybeSingle(),
      ]);
      if (!q?.lessons || !a) throw new Unbuildable("answer_missing");
      return {
        subject: `Your question about “${q.lessons.title}” has an answer`,
        react: <AnswerPosted lesson={q.lessons.title} question={q.body} answer={a.body} label={a.author_label} lessonUrl={`${site()}/learn/${q.lessons.courses?.slug}/${q.lesson_id}#questions`} />,
      };
    }
    case "course_completed": {
      const { data: c } = await db.from("certificates").select("id, course_title, certificate_number, revoked_at").eq("id", String(p.certificate_id)).maybeSingle();
      if (!c || c.revoked_at) throw new Unbuildable("certificate_missing");
      return {
        subject: `You finished ${c.course_title}`,
        react: <CourseCompleted name={await nameOf(db, job.user_id)} course={c.course_title} number={c.certificate_number} certificateUrl={`${site()}/certificates/${c.id}`} />,
      };
    }
    case "study_reminder": {
      const { data: l } = await db.from("lessons").select("id, title, courses(title, slug)").eq("id", String(p.lesson_id)).maybeSingle();
      if (!l?.courses || !job.user_id) throw new Unbuildable("lesson_missing");
      const unsub = `${site()}/api/unsubscribe?list=reminders&u=${job.user_id}&t=${unsubscribeToken(job.user_id, "reminders")}`;
      return {
        subject: `Pick up where you left off: ${l.title}`,
        react: <StudyReminder name={await nameOf(db, job.user_id)} course={l.courses.title} lesson={l.title} resumeUrl={`${site()}/learn/${l.courses.slug}/${l.id}`} preferencesUrl={unsub} />,
        headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      };
    }
    case "announcement": {
      const { data: an } = await db.from("announcements").select("subject, body, courses(title, slug)").eq("id", String(p.announcement_id)).maybeSingle();
      if (!an || !job.user_id) throw new Unbuildable("announcement_missing");
      const unsub = `${site()}/api/unsubscribe?list=announcements&u=${job.user_id}&t=${unsubscribeToken(job.user_id, "announcements")}`;
      return {
        subject: an.subject,
        react: <Announcement subject={an.subject} body={an.body} ctaUrl={an.courses ? `${site()}/courses/${an.courses.slug}` : null} ctaLabel={an.courses ? `See ${an.courses.title}` : null} unsubscribeUrl={unsub} />,
        // RFC 8058 one-click unsubscribe (required by Gmail/Yahoo for bulk mail).
        headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      };
    }
    default:
      throw new Unbuildable(`unknown_kind_${job.kind}`);
  }
}
