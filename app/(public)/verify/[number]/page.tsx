import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { VerifyResult } from "@/components/certificate/verify-result";
import { normaliseNumber, verifyCertificate } from "@/lib/data/certificates";
import { VerifyForm } from "@/components/certificate/verify-form";

export const metadata: Metadata = { title: "Certificate verification", robots: { index: false } };

export default async function VerifyNumber({ params }: { params: Promise<{ number: string }> }) {
  const raw = decodeURIComponent((await params).number);
  const number = normaliseNumber(raw);
  if (number !== raw) redirect(`/verify/${encodeURIComponent(number)}`);
  const result = await verifyCertificate(number);
  return (
    <VerifyForm defaultValue={number}>
      <VerifyResult number={number} result={result} />
    </VerifyForm>
  );
}
