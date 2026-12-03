import type { ReactNode } from "react";

export type CertificateData = {
  number: string;
  recipientName: string;
  courseTitle: string;
  issuedAt: string; // ISO
  revoked?: boolean;
};

export function issuedOn(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}

/** Display host for the printed "verify at" line (no scheme). */
export function verifyHost(siteUrl: string) {
  return siteUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

/**
 * The certificate as a landscape (11 × 8.5) sheet. Sizes are container-query
 * units so it scales from a phone to a full screen and prints the same. The
 * PDF (lib/certificate/pdf.ts) draws the same layout.
 */
export function Certificate({ data, siteUrl, seal }: { data: CertificateData; siteUrl: string; seal?: ReactNode }) {
  return (
    <div className="@container relative aspect-[11/8.5] w-full">
      <div className="absolute inset-0 overflow-hidden rounded-[1.2cqw] bg-[#fbfaf6] text-ink shadow-[0_30px_60px_-25px_rgb(20_19_17/0.45),0_10px_20px_-10px_rgb(20_19_17/0.25)] print:rounded-none print:shadow-none">
        {/* paper warmth */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_30%,rgb(255_255_255/0.9),rgb(243_240_232/0.6)_70%,rgb(228_222_209/0.7))]" />
        {/* borders */}
        <div className="pointer-events-none absolute inset-[2.6cqw] border-[0.35cqw] border-gold" />
        <div className="pointer-events-none absolute inset-[3.5cqw] border-[0.12cqw] border-gold/70" />

        <div className="relative flex h-full flex-col items-center px-[10cqw] pt-[8.4cqw] text-center">
          <p className="font-display text-[1.45cqw] font-bold tracking-[0.42em] text-gold-deep uppercase">Joshua David Academy</p>
          <p className="mt-[2.6cqw] font-display text-[4.6cqw] leading-none font-extrabold tracking-[-0.01em]">Certificate of Completion</p>
          <div className="flex w-full flex-1 flex-col items-center justify-center pb-[1cqw]">
          <p className="text-[1.75cqw] text-muted">This certifies that</p>
          <p className="mt-[1.3cqw] max-w-full font-display text-[clamp(1rem,5.2cqw,5.2cqw)] leading-[1.05] font-extrabold break-words">{data.recipientName}</p>
          <span aria-hidden="true" className="mt-[1.6cqw] block h-[max(1px,0.22cqw)] w-[34cqw] bg-gold" />
          <p className="mt-[2cqw] text-[1.75cqw] text-muted">has completed the course</p>
          <p className="mt-[1cqw] max-w-[70cqw] font-display text-[2.9cqw] leading-[1.15] font-semibold">{data.courseTitle}</p>
          </div>

          <div className="mb-[6.2cqw] grid w-full grid-cols-[1fr_auto_1fr] items-end gap-[3cqw] text-[1.25cqw] leading-snug">
            <div className="text-left">
              <p className="font-bold">{issuedOn(data.issuedAt)}</p>
              <p className="text-muted">Date issued</p>
            </div>
            <div className="w-[14cqw]">{seal ?? <WaxSeal />}</div>
            <div className="text-right">
              <p className="font-bold tracking-wide">{data.number}</p>
              <p className="text-muted">Verify at {verifyHost(siteUrl)}/verify</p>
            </div>
          </div>
        </div>

        {data.revoked && (
          <div className="absolute inset-0 grid place-items-center bg-[#fbfaf6]/70">
            <p className="-rotate-12 border-[0.5cqw] border-danger px-[3cqw] py-[1cqw] font-display text-[6cqw] font-extrabold tracking-widest text-danger uppercase">Revoked</p>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Wax seal: an irregular disc of oxblood wax with a pressed ring and the
 * academy monogram. Pure SVG so it is crisp at any size and in print.
 */
export function WaxSeal({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={`block h-auto w-full ${className}`} role="img" aria-label="Academy seal">
      <defs>
        <radialGradient id="wax" cx="38%" cy="32%" r="75%">
          <stop offset="0" stopColor="#b2473a" />
          <stop offset="0.55" stopColor="#8b2a20" />
          <stop offset="1" stopColor="#5c1812" />
        </radialGradient>
        <radialGradient id="wax-in" cx="60%" cy="65%" r="70%">
          <stop offset="0" stopColor="#a13b2f" />
          <stop offset="1" stopColor="#6e1f17" />
        </radialGradient>
      </defs>
      <path
        d="M60 4c8 0 11 5 18 7s13-1 18 5 2 12 6 18 10 9 10 17-6 10-7 17 4 13-1 19-12 3-17 8-6 13-14 15-12-3-19-3-12 6-19 2-6-11-11-15-13-5-15-12 4-12 3-19-8-11-5-18 10-7 13-13 0-12 6-16 12 1 18-2 11-10 16-10z"
        fill="url(#wax)"
      />
      <circle cx="60" cy="60" r="36" fill="url(#wax-in)" />
      <circle cx="60" cy="60" r="36" fill="none" stroke="#4a130e" strokeOpacity="0.55" strokeWidth="2" />
      <circle cx="60" cy="60" r="31" fill="none" stroke="#d8806f" strokeOpacity="0.35" strokeWidth="1" strokeDasharray="1.5 3" />
      <text x="60" y="70" textAnchor="middle" fontFamily="var(--font-inter-tight), system-ui, sans-serif" fontWeight="800" fontSize="27" letterSpacing="-0.5" fill="#4a130e" fillOpacity="0.55">JD</text>
      <text x="59" y="69" textAnchor="middle" fontFamily="var(--font-inter-tight), system-ui, sans-serif" fontWeight="800" fontSize="27" letterSpacing="-0.5" fill="#e3a191" fillOpacity="0.55">JD</text>
      <path d="M34 34c8-9 22-13 34-10" fill="none" stroke="#fff" strokeOpacity="0.28" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
