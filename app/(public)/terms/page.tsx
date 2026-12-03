import type { Metadata } from "next";
import Link from "next/link";
import { ContactLine, LegalPage } from "@/components/public/legal-page";
import { getPublicSettings } from "@/lib/data/settings";

export const metadata: Metadata = { title: "Terms", description: "The terms for using Joshua David Academy." };

export default async function TermsPage() {
  const { supportEmail } = await getPublicSettings();
  return (
    <LegalPage title="Terms" intro={<p>These terms cover your use of Joshua David Academy, the online courses of the ministry of Joshua David.</p>}>
      <h2>Your account</h2>
      <p>You sign in with a code sent to your email, so keep your email account secure. One account is for one person. You&rsquo;re responsible for what happens under your account.</p>

      <h2>Courses and access</h2>
      <p>When you buy a course, you get personal access to it for as long as the academy runs, including courses the ministry later retires from the catalog. Some lessons are free to watch with a free account. Access may also be given by the ministry as a gift or scholarship.</p>

      <h2>Using the teaching</h2>
      <p>Course videos, audio, notes and other materials belong to the ministry. They&rsquo;re for your own study and for sharing what you learn in conversation, teaching and preaching. Please don&rsquo;t copy, record, resell or publish the course materials, or share your account.</p>

      <h2>Payments and refunds</h2>
      <p>Prices are shown before you pay, and payments are processed securely by Stripe. Refunds are described in our <Link href="/refunds">refund policy</Link>.</p>

      <h2>Questions and conduct</h2>
      <p>Please keep questions respectful. The ministry may decline to answer, or remove content that&rsquo;s abusive or unlawful, and may suspend accounts that misuse the academy.</p>

      <h2>Changes</h2>
      <p>We may update these terms. If a change matters, we&rsquo;ll let you know by email or on the site.</p>

      <h2>Contact</h2>
      <p>Questions about these terms: <ContactLine email={supportEmail} />.</p>
    </LegalPage>
  );
}
