import { Button, Section, Text } from "@react-email/components";
import { brand, EmailLayout, Heading1, Paragraph } from "./layout";

/**
 * Transactional emails sent by the outbox worker. Content is plain and
 * warm; every email works without images. Never includes reflections,
 * secrets or another student's details.
 */

function CTA({ href, children }: { href: string; children: string }) {
  return (
    <Section style={{ margin: "8px 0 24px" }}>
      <Button href={href} style={{ backgroundColor: brand.ink, color: brand.paper, borderRadius: 999, padding: "14px 26px", fontFamily: brand.display, fontWeight: 700, fontSize: 17 }}>
        {children}
      </Button>
    </Section>
  );
}

function Rows({ rows }: { rows: [string, string][] }) {
  return (
    <Section style={{ margin: "8px 0 24px", backgroundColor: brand.cream, borderRadius: 16, padding: "16px 20px", border: `1px solid ${brand.line}` }}>
      {rows.map(([k, v]) => (
        <Text key={k} style={{ margin: "4px 0", fontSize: 16, lineHeight: "24px", color: brand.ink }}>
          <span style={{ color: brand.muted }}>{k}: </span><strong>{v}</strong>
        </Text>
      ))}
    </Section>
  );
}

function Quote({ children }: { children: string }) {
  return (
    <Section style={{ margin: "8px 0 20px", borderLeft: `4px solid ${brand.gold}`, padding: "4px 0 4px 16px" }}>
      <Text style={{ margin: 0, fontSize: 17, lineHeight: "27px", color: brand.ink, whiteSpace: "pre-line" }}>{children}</Text>
    </Section>
  );
}

/** Q8: one email for a paid purchase — receipt + "you're enrolled". Worded to also fit a flagged duplicate charge. */
export function PurchaseReceipt(p: { name: string | null; course: string; courseUrl: string; rows: [string, string][]; supportEmail: string | null }) {
  return (
    <EmailLayout preview={`You're enrolled in ${p.course}. Your receipt is inside.`}>
      <Heading1>You&rsquo;re enrolled{p.name ? `, ${p.name}` : ""}</Heading1>
      <Paragraph>Thank you for your purchase. <strong>{p.course}</strong> is in your library now, with lifetime access.</Paragraph>
      <CTA href={p.courseUrl}>Start the course</CTA>
      <Text style={{ margin: "0 0 4px", fontSize: 15, fontWeight: 700, color: brand.muted, textTransform: "uppercase", letterSpacing: "0.08em" }}>Receipt</Text>
      <Rows rows={p.rows} />
      <Paragraph>If anything about this charge looks wrong — for example, if you were charged twice — {p.supportEmail ? <>email <a href={`mailto:${p.supportEmail}`}>{p.supportEmail}</a></> : "reply to this email"} and we&rsquo;ll make it right.</Paragraph>
    </EmailLayout>
  );
}

export function AccessGranted(p: { name: string | null; course: string; courseUrl: string }) {
  return (
    <EmailLayout preview={`${p.course} has been added to your library.`}>
      <Heading1>A course for you{p.name ? `, ${p.name}` : ""}</Heading1>
      <Paragraph><strong>{p.course}</strong> has been added to your Joshua David Academy library. It&rsquo;s yours to keep.</Paragraph>
      <CTA href={p.courseUrl}>Open the course</CTA>
      <Paragraph>To sign in, use this email address. We&rsquo;ll send you a 6-digit code — no password needed.</Paragraph>
    </EmailLayout>
  );
}

export function RefundProcessed(p: { course: string; amount: string; full: boolean; libraryUrl: string }) {
  return (
    <EmailLayout preview={`Your refund of ${p.amount} is on its way.`}>
      <Heading1>Your refund is on its way</Heading1>
      <Paragraph>We&rsquo;ve refunded <strong>{p.amount}</strong> for <strong>{p.course}</strong>. Depending on your bank, it can take 5–10 business days to appear.</Paragraph>
      {p.full
        ? <Paragraph>Because this was a full refund, the course has been removed from your library. Your notes and progress are kept, in case you come back.</Paragraph>
        : <Paragraph>You still have full access to the course.</Paragraph>}
      {!p.full && <CTA href={p.libraryUrl}>Go to my library</CTA>}
    </EmailLayout>
  );
}

export function QuestionReceived(p: { course: string; lesson: string; body: string; inboxUrl: string }) {
  return (
    <EmailLayout preview={`New question on “${p.lesson}”`} footer="You're receiving this because you're an administrator of Joshua David Academy.">
      <Heading1>A new question</Heading1>
      <Paragraph>On <strong>{p.course}</strong> · {p.lesson}:</Paragraph>
      <Quote>{p.body}</Quote>
      <CTA href={p.inboxUrl}>Answer in the Q&amp;A inbox</CTA>
    </EmailLayout>
  );
}

export function AnswerPosted(p: { lesson: string; question: string; answer: string; label: string; lessonUrl: string }) {
  return (
    <EmailLayout preview={`Your question about “${p.lesson}” has an answer.`}>
      <Heading1>Your question has an answer</Heading1>
      <Paragraph>You asked about <strong>{p.lesson}</strong>:</Paragraph>
      <Quote>{p.question}</Quote>
      <Paragraph><strong>{p.label}</strong> replied:</Paragraph>
      <Quote>{p.answer}</Quote>
      <CTA href={p.lessonUrl}>Back to the lesson</CTA>
    </EmailLayout>
  );
}

export function CourseCompleted(p: { name: string | null; course: string; certificateUrl: string; number: string }) {
  return (
    <EmailLayout preview={`You finished ${p.course}. Your certificate is ready.`}>
      <Heading1>Well done{p.name ? `, ${p.name}` : ""}</Heading1>
      <Paragraph>You&rsquo;ve finished every lesson of <strong>{p.course}</strong>. Your certificate of completion is ready to view, download and share.</Paragraph>
      <CTA href={p.certificateUrl}>See my certificate</CTA>
      <Paragraph>Certificate number <strong>{p.number}</strong>. Anyone can confirm it at joshuadavidacademy.com/verify.</Paragraph>
    </EmailLayout>
  );
}

export function StudyReminder(p: { name: string | null; course: string; lesson: string; resumeUrl: string; preferencesUrl: string }) {
  return (
    <EmailLayout preview={`Pick up where you left off: ${p.lesson}`}
      footer={<>You&rsquo;re getting this because study reminders are on. <a href={p.preferencesUrl} style={{ color: brand.muted }}>Turn them off</a>.</>}>
      <Heading1>Pick up where you left off{p.name ? `, ${p.name}` : ""}</Heading1>
      <Paragraph>Your next lesson in <strong>{p.course}</strong> is waiting: <strong>{p.lesson}</strong>.</Paragraph>
      <CTA href={p.resumeUrl}>Continue</CTA>
    </EmailLayout>
  );
}

export function Announcement(p: { subject: string; body: string; ctaUrl: string | null; ctaLabel: string | null; unsubscribeUrl: string }) {
  return (
    <EmailLayout preview={p.body.slice(0, 120)}
      footer={<>You&rsquo;re getting this because you chose to hear about new courses. <a href={p.unsubscribeUrl} style={{ color: brand.muted }}>Unsubscribe</a>.</>}>
      <Heading1>{p.subject}</Heading1>
      {p.body.split(/\n{2,}/).map((para, i) => <Paragraph key={i}>{para}</Paragraph>)}
      {p.ctaUrl && <CTA href={p.ctaUrl}>{p.ctaLabel ?? "Take a look"}</CTA>}
    </EmailLayout>
  );
}
