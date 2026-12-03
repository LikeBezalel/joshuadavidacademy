"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, useTransition } from "react";
import { receiveCertificate, type ReceivedCertificate } from "@/app/(student)/learn/certificate-actions";
import { Certificate, WaxSeal } from "@/components/certificate/certificate";
import { buttonClass } from "@/components/ui/button";

/**
 * Receive a certificate: confirm the printed name, then the sheet rises and the
 * wax seal is pressed onto it. Reduced motion: a plain fade, no movement.
 */
export function CertificateReveal({ courseId, courseSlug, courseTitle, defaultName, siteUrl }: { courseId: string; courseSlug: string; courseTitle: string; defaultName: string; siteUrl: string }) {
  const [name, setName] = useState(defaultName);
  const [error, setError] = useState<string | null>(null);
  const [cert, setCert] = useState<ReceivedCertificate | null>(null);
  const [pending, start] = useTransition();

  if (cert) return <Revealed cert={cert} courseSlug={courseSlug} siteUrl={siteUrl} />;

  return (
    <form
      className="card mx-auto grid max-w-xl gap-6 p-7 sm:p-10"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await receiveCertificate({ courseId, name });
          if (r.ok) setCert(r.certificate);
          else setError(r.error);
        });
      }}
    >
      <div>
        <p className="eyebrow text-gold-deep">Course complete</p>
        <h1 className="mt-2 text-[clamp(2rem,5vw,2.8rem)] leading-tight font-extrabold">Receive your certificate</h1>
        <p className="mt-3 text-ink-soft">
          You finished <span className="font-bold">{courseTitle}</span>. Confirm your name exactly as it should be printed. It can&rsquo;t be changed by you afterwards (the ministry team can correct it if needed).
        </p>
      </div>
      <label className="grid gap-2">
        <span className="font-bold">Name on the certificate</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          minLength={2}
          maxLength={120}
          autoComplete="name"
          className="rounded-2xl border border-line bg-paper px-4 py-3.5 text-[1.15rem]"
        />
      </label>
      {error && <p role="alert" className="font-bold text-danger">{error}</p>}
      <button disabled={pending} className={buttonClass("primary", "lg")}>
        {pending ? "Preparing your certificate…" : "Receive your certificate"}
      </button>
    </form>
  );
}

function Revealed({ cert, courseSlug, siteUrl }: { cert: ReceivedCertificate; courseSlug: string; siteUrl: string }) {
  const reduce = useReducedMotion();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const data = { number: cert.number, recipientName: cert.recipientName, courseTitle: cert.courseTitle, issuedAt: cert.issuedAt };

  const seal = reduce ? (
    <WaxSeal />
  ) : (
    <div className="relative">
      <motion.span
        aria-hidden="true"
        className="absolute inset-0 rounded-full border-2 border-gold"
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: [0.8, 1.9], opacity: [0, 0.7, 0] }}
        transition={{ delay: 1.5, duration: 0.9, ease: "easeOut", times: [0, 1] }}
      />
      <motion.div
        initial={{ scale: 2.4, y: "-60%", rotate: -24, opacity: 0, filter: "drop-shadow(0 40px 30px rgb(0 0 0 / 0.35))" }}
        animate={{ scale: [2.4, 0.88, 1.05, 1], y: ["-60%", "0%", "0%", "0%"], rotate: [-24, 4, -1, 0], opacity: [0, 1, 1, 1], filter: ["drop-shadow(0 40px 30px rgb(0 0 0 / 0.35))", "drop-shadow(0 2px 2px rgb(0 0 0 / 0.3))", "drop-shadow(0 3px 4px rgb(0 0 0 / 0.25))", "drop-shadow(0 3px 4px rgb(0 0 0 / 0.25))"] }}
        transition={{ delay: 1.05, duration: 0.85, times: [0, 0.55, 0.78, 1], ease: ["easeIn", "easeOut", "easeInOut"] }}
      >
        <WaxSeal />
      </motion.div>
    </div>
  );

  return (
    <div className="grid gap-8">
      <div className="text-center">
        <p className="eyebrow text-gold-deep">Well done</p>
        <h1 ref={heading} tabIndex={-1} className="mt-2 text-[clamp(2rem,5vw,3rem)] font-extrabold outline-none">Your certificate</h1>
        <p role="status" className="sr-only">Your certificate for {cert.courseTitle} is ready. Number {cert.number}.</p>
      </div>
      <div className="mx-auto w-full max-w-[min(56rem,calc((100dvh-20rem)*11/8.5))] min-w-[min(100%,36rem)] [perspective:1600px]">
        <motion.div
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 80, rotateX: 18, scale: 0.94 }}
          animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, rotateX: 0, scale: 1 }}
          transition={reduce ? { duration: 0.4 } : { duration: 1, ease: [0.22, 1, 0.36, 1] }}
          style={{ transformOrigin: "50% 100%" }}
        >
          <Certificate data={data} siteUrl={siteUrl} seal={seal} />
        </motion.div>
      </div>
      <motion.div
        className="flex flex-wrap justify-center gap-3"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: reduce ? 0.3 : 2.1, duration: 0.5 }}
      >
        <a href={`/certificates/${cert.id}/pdf`} className={buttonClass("primary", "lg")}>Download PDF</a>
        <Link href={`/certificates/${cert.id}`} className={buttonClass("secondary", "lg")}>View and share</Link>
        <Link href={`/learn/${courseSlug}`} className={buttonClass("ghost", "lg")}>Back to the course</Link>
      </motion.div>
    </div>
  );
}
