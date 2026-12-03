import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "light" | "danger";
type Size = "md" | "lg" | "sm";

const base =
  "inline-flex items-center justify-center gap-2 rounded-full font-display font-semibold tracking-[-0.01em] transition-[background-color,color,transform,box-shadow] duration-200 ease-[var(--ease-out-soft)] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 select-none";
const variants: Record<Variant, string> = {
  primary: "bg-ink text-paper hover:bg-ink-soft",
  secondary: "bg-card text-ink shadow-[var(--shadow-card)] hover:bg-paper ring-1 ring-line",
  ghost: "text-ink hover:bg-black/5",
  light: "bg-paper text-ink hover:bg-white",
  danger: "bg-danger text-paper hover:brightness-110",
};
const sizes: Record<Size, string> = {
  sm: "min-h-10 px-4 text-[0.95rem]",
  md: "min-h-12 px-6 text-[1.05rem]",
  lg: "min-h-14 px-8 text-[1.15rem]",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra = "") {
  return `${base} ${variants[variant]} ${sizes[size]} ${extra}`;
}

export function Button({ variant = "primary", size = "md", className = "", ...props }: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button className={buttonClass(variant, size, className)} {...props} />;
}

export function ButtonLink({ href, variant = "primary", size = "md", className = "", children, ...rest }: { href: string; variant?: Variant; size?: Size; className?: string; children: ReactNode } & Omit<ComponentProps<typeof Link>, "href" | "className">) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)} {...rest}>
      {children}
    </Link>
  );
}

export function PlayIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={className} fill="currentColor"><path d="M4 2.6v10.8a.6.6 0 0 0 .9.52l8.6-5.4a.6.6 0 0 0 0-1.04L4.9 2.08A.6.6 0 0 0 4 2.6Z" /></svg>
  );
}
