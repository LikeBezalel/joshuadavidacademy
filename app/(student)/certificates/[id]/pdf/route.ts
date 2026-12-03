import { type NextRequest } from "next/server";
import { issuedOn, verifyHost } from "@/components/certificate/certificate";
import { getSessionUser } from "@/lib/auth";
import { certificatePdf } from "@/lib/certificate/pdf";
import { getCertificate } from "@/lib/data/certificates";
import { publicEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

/** The certificate as a PDF, for its owner (or an admin). RLS decides. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/certificates/[id]/pdf">) {
  const { id } = await ctx.params;
  if (!(await getSessionUser())) return new Response("Sign in to download your certificate.", { status: 401 });
  const cert = await getCertificate(id);
  if (!cert) return new Response("Not found", { status: 404 });
  const bytes = await certificatePdf({
    number: cert.number,
    recipientName: cert.recipientName,
    courseTitle: cert.courseTitle,
    issuedOn: issuedOn(cert.issuedAt),
    verifyLine: `Verify at ${verifyHost(publicEnv.siteUrl)}/verify`,
    revoked: cert.revoked,
  });
  const file = `${cert.courseTitle.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 60) || "course"}-certificate-${cert.number}.pdf`;
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${file.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(file)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
