import { issuedOn, WaxSeal } from "@/components/certificate/certificate";
import type { Verification } from "@/lib/data/certificates";

export function VerifyResult({ number, result }: { number: string; result: Verification }) {
  if (!result) {
    return (
      <div role="alert" className="card mt-8 p-7">
        <h2 className="text-[1.5rem] font-extrabold">No certificate found</h2>
        <p className="mt-2 text-ink-soft">We couldn&rsquo;t find a certificate numbered <span className="font-bold whitespace-nowrap">{number}</span>. Check the number on the certificate (it looks like JDA-XXXX-XXXX) and try again.</p>
      </div>
    );
  }
  return (
    <div role="status" className="card mt-8 grid gap-6 p-7 sm:grid-cols-[1fr_7rem] sm:items-center sm:p-9">
      <div>
        <p className={`eyebrow ${result.valid ? "text-success" : "text-danger"}`}>{result.valid ? "Valid certificate" : "Revoked certificate"}</p>
        <h2 className="mt-2 text-[clamp(1.6rem,4vw,2.2rem)] leading-tight font-extrabold">{result.recipientName}</h2>
        <p className="mt-2 text-[1.15rem] text-ink-soft">
          {result.valid ? "completed" : "was issued a certificate for"} <span className="font-bold text-ink">{result.courseTitle}</span> at Joshua David Academy{result.valid ? "" : ", which has since been revoked"}.
        </p>
        <p className="mt-3 text-muted">Issued {issuedOn(result.issuedAt)} · <span className="whitespace-nowrap">{number}</span></p>
      </div>
      {result.valid && <div className="hidden w-28 sm:block"><WaxSeal /></div>}
    </div>
  );
}
