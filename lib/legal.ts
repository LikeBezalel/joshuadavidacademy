/**
 * Legal pages (/terms, /privacy, /refunds) ship as drafts written from how the
 * academy actually works. The ministry must review them (PLAN §9: legal text
 * by Dec 20). Until `reviewed` is true each page says it is a draft.
 */
export const LEGAL = { reviewed: false, updated: "December 3, 2026" } as const;
