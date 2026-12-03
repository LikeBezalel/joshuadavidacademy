import type { Metadata } from "next";
import { ContactLine, LegalPage } from "@/components/public/legal-page";
import { getPublicSettings } from "@/lib/data/settings";

export const metadata: Metadata = { title: "Privacy", description: "What Joshua David Academy collects, why, and who helps us run it." };

export default async function PrivacyPage() {
  const { supportEmail } = await getPublicSettings();
  return (
    <LegalPage title="Privacy" intro={<p>We collect only what we need to run your courses, and we never sell your information.</p>}>
      <h2>What we collect</h2>
      <ul>
        <li><strong>Your account:</strong> your email address, your name if you add it, and your email preferences.</li>
        <li><strong>Your study:</strong> the courses you have, your place in each lesson, lessons you&rsquo;ve completed, quiz scores, and certificates.</li>
        <li><strong>What you write:</strong> questions you ask the ministry, and your private reflections.</li>
        <li><strong>Purchases:</strong> what you bought, the amount, and any refund. Card details go straight to Stripe; we never see or store them.</li>
        <li><strong>Technical data:</strong> basic logs and error reports that help us keep the site working.</li>
      </ul>

      <h2>Your reflections</h2>
      <p>Reflections are private to you. They never appear in any screen used by the ministry team, in search, in analytics or in email. To be plain about the limits: they are stored as ordinary text in our database, so the small number of people who maintain the academy&rsquo;s systems could technically read them, as they could any account data. We don&rsquo;t look, and we don&rsquo;t share them.</p>

      <h2>Questions you ask</h2>
      <p>Questions are private between you and the ministry team. If the team thinks an answer would help others, they may share the question and answer on the lesson without your name.</p>

      <h2>Emails</h2>
      <p>We always send receipts, sign-in codes and answers to your questions. Study reminders and news about new courses are optional: turn them off in your account or with the link in any of those emails.</p>

      <h2>Who helps us run the academy</h2>
      <p>These services process data on our behalf, only to provide their part of the academy:</p>
      <ul>
        <li><strong>Supabase</strong> (database and sign-in)</li>
        <li><strong>Stripe</strong> (payments)</li>
        <li><strong>Bunny.net</strong> (video streaming)</li>
        <li><strong>Resend</strong> (email delivery)</li>
        <li><strong>Vercel</strong> (hosting and privacy-friendly visit counts)</li>
        <li><strong>Sentry</strong> (error reports, without your reflections or questions)</li>
      </ul>

      <h2>Cookies</h2>
      <p>We use cookies only to keep you signed in. We don&rsquo;t use advertising or tracking cookies.</p>

      <h2>Your choices</h2>
      <p>You can update your name, email and preferences in your account at any time. To get a copy of your data or delete your account, email us at <ContactLine email={supportEmail} /> from the address on your account. Deleting your account removes your progress, reflections, questions and quiz results; we keep payment records as the law requires.</p>

      <h2>Contact</h2>
      <p>Questions about privacy: <ContactLine email={supportEmail} />.</p>
    </LegalPage>
  );
}
