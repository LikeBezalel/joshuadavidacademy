import Link from "next/link";
import { ArrowRightIcon, CheckIcon, HeadphonesIcon, LibraryIcon } from "@/components/ui/icons";

/** Below the carousel (which lives in the shared stage): how the Academy works. */
export default function HomePage() {
  return (
    <div className="mx-auto max-w-7xl px-6 pt-10 pb-24 sm:px-10">
      <section aria-labelledby="how-h">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="how-h" className="text-[clamp(2.2rem,5vw,3.6rem)] font-extrabold tracking-[-0.045em]">How it works</h2>
          <Link href="/courses" className="inline-flex min-h-12 items-center gap-2 font-bold hover:underline">All courses <ArrowRightIcon /></Link>
        </div>
        <ul className="mt-8 grid gap-6 md:grid-cols-3">
          {[
            { Icon: LibraryIcon, title: "Your own library", body: "Every course you enroll in sits on your shelf, with your place saved in every lesson." },
            { Icon: HeadphonesIcon, title: "Listen anywhere", body: "Switch to audio for the drive or a walk. Your progress follows you." },
            { Icon: CheckIcon, title: "Reflect and complete", body: "Guided reflection questions, downloadable notes, and a certificate when you finish." },
          ].map(({ Icon, title, body }) => (
            <li key={title} className="card p-8">
              <span className="grid size-12 place-items-center rounded-2xl bg-ink text-paper"><Icon className="size-6" /></span>
              <h3 className="mt-6 text-[1.6rem] font-extrabold">{title}</h3>
              <p className="mt-3 text-muted">{body}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
