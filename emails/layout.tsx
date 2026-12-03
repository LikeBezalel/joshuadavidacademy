import { Body, Container, Head, Hr, Html, Preview, Section, Text } from "@react-email/components";
import type { ReactNode } from "react";

/** Brand tokens shared by every email (mirrors app/globals.css). */
export const brand = {
  cream: "#F3F0E8",
  paper: "#FBFAF6",
  ink: "#141311",
  muted: "#5E5A52",
  gold: "#C9A35B",
  goldDeep: "#8A6A2E",
  line: "#E4DED1",
  font: "'Atkinson Hyperlegible Next', 'Helvetica Neue', Arial, sans-serif",
  display: "'Inter Tight', 'Helvetica Neue', Arial, sans-serif",
};

export function EmailLayout({ preview, children, footer }: { preview: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={{ backgroundColor: brand.cream, margin: 0, padding: "32px 12px", fontFamily: brand.font, color: brand.ink }}>
        <Container style={{ maxWidth: 520, margin: "0 auto", backgroundColor: brand.paper, borderRadius: 20, padding: "40px 32px", border: `1px solid ${brand.line}` }}>
          <Text style={{ margin: 0, fontFamily: brand.display, fontSize: 13, letterSpacing: "0.18em", textTransform: "uppercase", color: brand.goldDeep, fontWeight: 600 }}>
            Joshua David Academy
          </Text>
          <Section style={{ marginTop: 24 }}>{children}</Section>
          <Hr style={{ borderColor: brand.line, margin: "32px 0 20px" }} />
          <Text style={{ margin: 0, fontSize: 14, lineHeight: "22px", color: brand.muted }}>
            {footer ?? "You received this email because of activity on your Joshua David Academy account."}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

export function Heading1({ children }: { children: ReactNode }) {
  return (
    <Text style={{ margin: "0 0 12px", fontFamily: brand.display, fontSize: 28, lineHeight: "34px", fontWeight: 700, letterSpacing: "-0.02em", color: brand.ink }}>
      {children}
    </Text>
  );
}

export function Paragraph({ children }: { children: ReactNode }) {
  return <Text style={{ margin: "0 0 16px", fontSize: 18, lineHeight: "28px", color: brand.ink }}>{children}</Text>;
}

/** The 6-digit code, large and spaced so it is easy to read and type. */
export function CodeBox({ code }: { code: string }) {
  return (
    <Section style={{ margin: "8px 0 24px", backgroundColor: brand.cream, borderRadius: 16, padding: "20px 16px", textAlign: "center", border: `1px solid ${brand.line}` }}>
      <Text style={{ margin: 0, fontFamily: "'SFMono-Regular', Menlo, Consolas, monospace", fontSize: 40, lineHeight: "48px", letterSpacing: "0.3em", fontWeight: 700, color: brand.ink }}>
        {code}
      </Text>
    </Section>
  );
}
