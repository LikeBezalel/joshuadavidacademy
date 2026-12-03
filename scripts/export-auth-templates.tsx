// Renders the React Email auth templates to static HTML for Supabase.
// Usage: npm run emails:export
import { render } from "@react-email/render";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { authTemplates } from "../emails/auth/templates";

async function main() {
for (const [name, Component] of Object.entries(authTemplates)) {
  const html = await render(createElement(Component));
  if (!html.includes("{{ .Token }}")) throw new Error(`${name}: {{ .Token }} was escaped or lost`);
  if (/href="[^"]*(verify|token|confirm)/i.test(html)) throw new Error(`${name}: contains an auth link`);
  writeFileSync(join("supabase/templates", `${name}.html`), html);
  console.log(`supabase/templates/${name}.html`);
}
}

main().catch((e) => { console.error(e); process.exit(1); });
