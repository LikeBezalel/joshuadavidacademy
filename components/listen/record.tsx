import { CourseArt, type CoverTheme } from "@/components/course/course-art";

/**
 * The vinyl: grooved black disc with the course art as its label. The disc
 * spins at 33⅓ rpm while playing (paused, not reset, when stopped); the
 * light sheen stays still on top, like a real record under a lamp. The
 * tonearm swings onto the record while playing. Reduced motion: no spin,
 * no swing.
 */
export function Record({ slug, title, theme, imageUrl, playing }: { slug: string; title: string; theme: CoverTheme; imageUrl: string | null; playing: boolean }) {
  return (
    <div className="relative aspect-square w-full select-none" aria-hidden="true">
      {/* Disc */}
      <div className="absolute inset-[4%] rounded-full shadow-[0_40px_80px_-20px_rgb(0_0_0/0.55),0_18px_30px_-12px_rgb(0_0_0/0.45)]">
        <div
          className="absolute inset-0 rounded-full motion-safe:animate-[spin_1.8s_linear_infinite]"
          style={{ animationPlayState: playing ? "running" : "paused" }}
        >
          <div className="absolute inset-0 rounded-full bg-[#0d0c0b]" />
          <div className="absolute inset-[2%] rounded-full bg-[repeating-radial-gradient(circle_at_50%_50%,#121110_0px,#121110_1.6px,#1c1a18_2.2px,#121110_3px)]" />
          {/* A few wider "track gaps" */}
          <div className="absolute inset-[14%] rounded-full ring-1 ring-white/5" />
          <div className="absolute inset-[22%] rounded-full ring-1 ring-white/5" />
          {/* Label */}
          <div className="absolute inset-[31%] overflow-hidden rounded-full ring-4 ring-black/60">
            <CourseArt title={title} slug={slug} theme={theme} imageUrl={imageUrl} showTitle={false} className="size-full" />
            <div className="absolute inset-0 grid place-items-center">
              <span className="block size-[9%] rounded-full bg-[#e9e4d8] shadow-[inset_0_1px_2px_rgb(0_0_0/0.6)]" />
            </div>
          </div>
        </div>
        {/* Static sheen */}
        <div className="pointer-events-none absolute inset-0 rounded-full bg-[conic-gradient(from_200deg,rgb(255_255_255/0)_0deg,rgb(255_255_255/0.10)_30deg,rgb(255_255_255/0)_70deg,rgb(255_255_255/0)_200deg,rgb(255_255_255/0.07)_230deg,rgb(255_255_255/0)_270deg)]" />
      </div>

      {/* Tonearm: pivot top-right, swings onto the outer grooves while playing */}
      <svg viewBox="0 0 200 200" className="pointer-events-none absolute -top-[2%] -right-[6%] h-[62%] w-[62%] overflow-visible">
        <g
          className="transition-transform duration-[900ms] ease-[cubic-bezier(0.34,1.2,0.64,1)] motion-reduce:transition-none"
          style={{ transformOrigin: "160px 34px", transform: playing ? "rotate(24deg)" : "rotate(0deg)" }}
        >
          <circle cx="160" cy="34" r="17" fill="#d9d4c8" />
          <circle cx="160" cy="34" r="9" fill="#9b968b" />
          <path d="M160 34 L156 128 Q154 150 136 166" fill="none" stroke="#e7e2d6" strokeWidth="6" strokeLinecap="round" />
          <rect x="122" y="160" width="24" height="15" rx="3" transform="rotate(-38 134 167)" fill="#2b2926" />
          <rect x="172" y="20" width="16" height="12" rx="3" fill="#7d786d" />
        </g>
      </svg>
    </div>
  );
}
