import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CertificateReveal } from "@/components/certificate/reveal";
import { buttonClass } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { getStudentCourse } from "@/lib/data/learn";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Your certificate", robots: { index: false } };

type Params = { params: Promise<{ course: string }> };

export default async function ReceiveCertificate({ params }: Params) {
  const { course: slug } = await params;
  const user = await requireUser(`/learn/${slug}/certificate`);
  const course = await getStudentCourse(slug, user.id);
  if (!course) notFound();
  if (course.certificateId) redirect(`/certificates/${course.certificateId}`);
  if (!course.hasAccess) redirect(`/learn/${course.slug}`);

  const supabase = await createClient();
  const [{ data: revoked }, { data: profile }] = await Promise.all([
    supabase.from("certificates").select("id").eq("user_id", user.id).eq("course_id", course.id).not("revoked_at", "is", null).maybeSingle(),
    supabase.from("profiles").select("full_name").eq("id", user.id).single(),
  ]);
  const remaining = course.lessons.filter((l) => !l.completed);

  return (
    <div className="mx-auto max-w-6xl px-5 pt-8 pb-20 sm:px-10 sm:pt-14">
      <Link href={`/learn/${course.slug}`} className="text-[1.05rem] font-bold text-muted hover:text-ink">← {course.title}</Link>
      <div className="mt-8">
        {revoked ? (
          <Message title="Your certificate is no longer active">
            The certificate for this course was withdrawn by the ministry team. If you think this is a mistake, please contact support.
          </Message>
        ) : remaining.length > 0 || course.lessons.length === 0 ? (
          <Message title="Almost there">
            Finish every lesson to receive your certificate. {remaining.length === 1 ? "One lesson is" : `${remaining.length} lessons are`} still to go.
            <Link href={`/learn/${course.slug}/${remaining[0]?.id ?? ""}`} className={buttonClass("primary", "lg", "mt-6 flex w-fit")}>Continue with lesson {remaining[0]?.number}</Link>
          </Message>
        ) : (
          <CertificateReveal courseId={course.id} courseSlug={course.slug} courseTitle={course.title} defaultName={profile?.full_name ?? ""} siteUrl={publicEnv.siteUrl} />
        )}
      </div>
    </div>
  );
}

function Message({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card mx-auto max-w-xl p-7 sm:p-10">
      <h1 className="text-[clamp(2rem,5vw,2.6rem)] font-extrabold">{title}</h1>
      <div className="mt-3 text-[1.1rem] text-ink-soft">{children}</div>
    </div>
  );
}
