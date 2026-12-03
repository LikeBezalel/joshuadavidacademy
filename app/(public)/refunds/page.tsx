import type { Metadata } from "next";
import { ContactLine, LegalPage } from "@/components/public/legal-page";
import { getPublicSettings } from "@/lib/data/settings";

export const metadata: Metadata = { title: "Refund policy", description: "How refunds work at Joshua David Academy." };

export default async function RefundsPage() {
  const { supportEmail } = await getPublicSettings();
  return (
    <LegalPage title="Refund policy" intro={<p>If a course isn&rsquo;t right for you, tell us. We want every student to be glad they came.</p>}>
      <h2>Asking for a refund</h2>
      <p>Email us at <ContactLine email={supportEmail} /> from the address you used to buy the course, and tell us which course. The ministry team reviews every request.</p>

      <h2>What happens after a refund</h2>
      <ul>
        <li>The money goes back to the card you paid with. Your bank usually shows it within 5 to 10 business days.</li>
        <li>A full refund ends your access to that course. A partial refund doesn&rsquo;t.</li>
        <li>Your progress and reflections are kept, so if you buy the course again you pick up where you left off.</li>
        <li>A certificate you&rsquo;ve already received stays valid: it records study you completed.</li>
      </ul>

      <h2>Card disputes</h2>
      <p>Please contact us before disputing a charge with your bank; we can usually help faster. While a dispute is open, access to that course is paused.</p>
    </LegalPage>
  );
}
