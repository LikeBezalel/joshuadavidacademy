import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { VerifyForm } from "@/components/certificate/verify-form";
import { normaliseNumber } from "@/lib/data/certificates";

export const metadata: Metadata = {
  title: "Verify a certificate",
  description: "Confirm a Joshua David Academy certificate of completion by its number.",
};

/** Search form; the result lives at /verify/[number] so it can be shared. */
export default async function Verify({ searchParams }: { searchParams: Promise<{ number?: string }> }) {
  const { number } = await searchParams;
  if (number?.trim()) redirect(`/verify/${encodeURIComponent(normaliseNumber(number))}`);
  return <VerifyForm />;
}
