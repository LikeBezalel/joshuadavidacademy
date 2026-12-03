import { CodeBox, EmailLayout, Heading1, Paragraph } from "../layout";

/**
 * Supabase Auth email templates (Decision 1 / Q1): a 6-digit code, never a link.
 * Exported to static HTML (supabase/templates/*.html) and pasted into the
 * Supabase dashboard for staging/production. Go-template variables are kept
 * literally: {{ .Token }}, {{ .NewEmail }}.
 */
const TOKEN = "{{ .Token }}";

export function SignInCode() {
  return (
    <EmailLayout preview="Your sign-in code is inside. It expires in 10 minutes."
      footer="If you didn't try to sign in, you can ignore this email. Nobody can sign in without this code.">
      <Heading1>Your sign-in code</Heading1>
      <Paragraph>Type this code on the sign-in screen. It works once and expires in 10 minutes.</Paragraph>
      <CodeBox code={TOKEN} />
      <Paragraph>We never ask for this code by phone or text.</Paragraph>
    </EmailLayout>
  );
}

export function EmailChangeCode() {
  return (
    <EmailLayout preview="Confirm your email change with this code."
      footer="If you didn't ask to change your email, don't enter this code, and contact us through the Support page.">
      <Heading1>Confirm your email change</Heading1>
      <Paragraph>Someone asked to change the email on your account to {"{{ .NewEmail }}"}. Enter this code on the account page to confirm.</Paragraph>
      <CodeBox code={TOKEN} />
      <Paragraph>A separate code is sent to each address. Both are needed.</Paragraph>
    </EmailLayout>
  );
}

export function ReauthenticationCode() {
  return (
    <EmailLayout preview="Your confirmation code is inside.">
      <Heading1>Your confirmation code</Heading1>
      <Paragraph>Enter this code to confirm it&rsquo;s you.</Paragraph>
      <CodeBox code={TOKEN} />
    </EmailLayout>
  );
}

export const authTemplates = {
  magic_link: SignInCode,
  confirmation: SignInCode,
  email_change: EmailChangeCode,
  reauthentication: ReauthenticationCode,
} as const;
