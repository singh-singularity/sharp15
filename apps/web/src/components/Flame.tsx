'use client';

/** Gerijoy flame. Lit when the streak is alive, grey when it is waiting. */
export function Flame({
  size = 56,
  lit = true,
  title,
}: {
  size?: number;
  lit?: boolean;
  title?: string;
}) {
  const outer = lit ? 'url(#gj-flame-outer)' : '#b9b2a6';
  const inner = lit ? 'url(#gj-flame-inner)' : '#ddd6ca';
  return (
    <svg
      className={lit ? 'gj-flame gj-flame-lit' : 'gj-flame'}
      viewBox="0 0 64 80"
      width={size}
      height={Math.round(size * 1.2)}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <defs>
        <linearGradient id="gj-flame-outer" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#e0471f" />
          <stop offset="55%" stopColor="#ff7a1a" />
          <stop offset="100%" stopColor="#ffb02e" />
        </linearGradient>
        <linearGradient id="gj-flame-inner" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#ffc93c" />
          <stop offset="100%" stopColor="#fff3b0" />
        </linearGradient>
      </defs>
      <path
        d="M32 3 C35 17 51 27 50 47 C49 65 41 76 32 78 C23 76 15 65 14 47 C13 32 24 25 27 11 C29 18 30 24 31 28 C33 20 33 11 32 3 Z"
        fill={outer}
      />
      <path
        d="M32 36 C38 43 42 49 41 57 C40 66 36 71 32 72 C28 71 24 66 23 57 C22 49 27 43 32 36 Z"
        fill={inner}
      />
      {lit ? (
        <>
          <circle cx="49" cy="18" r="2.2" fill="#ffc93c" opacity="0.9" />
          <circle cx="14" cy="24" r="1.6" fill="#ffb02e" opacity="0.8" />
        </>
      ) : null}
    </svg>
  );
}
