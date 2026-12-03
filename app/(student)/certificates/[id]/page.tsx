import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Certificate, verifyHost } from "@/components/certificate/certificate";
import { CopyButton, PrintButton } from "@/components/certificate/share";
import { buttonClass } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { getCertificate } from "@/lib/data/certificates";
import { publicEnv } from "@/lib/env";

export const metadata: Metadata = { title: "Certificate", robots: { index: false } };

export default async function CertificatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireUser(`/certificates/${id}`);
  const cert = await getCertificate(id);
  if (!cert) notFound();
  const verifyUrl = `${publicEnv.siteUrl}/verify/${cert.number}`;

  return (
    <div className="mx-auto max-w-6xl px-5 pt-8 pb-20 sm:px-10 sm:pt-14 print:p-0">
      <div className="print:hidden">
        {cert.courseSlug && <Link href={`/learn/${cert.courseSlug}`} className="text-[1.05rem] font-bold text-muted hover:text-ink">← {cert.courseTitle}</Link>}
        <h1 className="mt-6 text-[clamp(2rem,5vw,3rem)] font-extrabold">Certificate of Completion</h1>
        {cert.revoked && <p role="alert" className="mt-3 font-bold text-danger">This certificate has been revoked{cert.revokedReason ? `: ${cert.revokedReason}` : "."}</p>}
      </div>
      <div className="print-certificate mx-auto mt-8 w-full max-w-[min(56rem,calc((100dvh-14rem)*11/8.5))] min-w-[min(100%,36rem)] print:mt-0 print:max-w-none">
        <Certificate data={cert} siteUrl={publicEnv.siteUrl} />
      </div>
      {!cert.revoked && (
        <div className="mt-8 grid gap-6 print:hidden">
          <div className="flex flex-wrap justify-center gap-3">
            <a href={`/certificates/${cert.id}/pdf`} className={buttonClass("primary", "lg")}>Download PDF</a>
            <PrintButton />
          </div>
          <div className="card mx-auto grid w-full max-w-2xl grid-cols-[minmax(0,1fr)] gap-3 p-6">
            <h2 className="text-[1.3rem] font-extrabold">Share it</h2>
            <p className="text-ink-soft">Anyone can confirm this certificate at {verifyHost(publicEnv.siteUrl)}/verify with the number <span className="font-bold whitespace-nowrap">{cert.number}</span>, or with this link. It shows only your name, the course and the date.</p>
            <div className="flex min-w-0 flex-wrap items-center gap-3">
              <code className="min-w-0 flex-1 truncate rounded-xl bg-paper px-3 py-2.5 ring-1 ring-line">{verifyUrl}</code>
              <CopyButton text={verifyUrl} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
