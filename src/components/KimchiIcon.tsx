import { useId } from 'react';

/**
 * Hand-made napa-cabbage kimchi (baechu-kimchi) icon: a whole cabbage head
 * with pale leaf ribs, green leaf tops and red chili paste.
 * The same drawing is used for the splash screen, the app icon and the score.
 *
 * fill: 1 = full kimchi, 0.5 = left half filled, 0 = empty outline.
 */
export function KimchiIcon({ size = 48, fill = 1, title, className }: { size?: number; fill?: number; title?: string; className?: string }) {
  const uid = useId().replace(/:/g, '');
  const clipId = `kclip-${uid}`;
  const hidden = !title;
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role={hidden ? undefined : 'img'}
      aria-hidden={hidden ? true : undefined}
      aria-label={title}
      focusable="false"
    >
      <defs>
        <clipPath id={clipId}>
          <rect x="0" y="0" width={64 * Math.max(0, Math.min(1, fill))} height="64" />
        </clipPath>
      </defs>
      {/* Empty state: soft outline so empty kimchis still read as a scale */}
      <KimchiShape variant="empty" />
      {fill > 0 && (
        <g clipPath={`url(#${clipId})`}>
          <KimchiShape variant="full" />
        </g>
      )}
    </svg>
  );
}

function KimchiShape({ variant }: { variant: 'full' | 'empty' }) {
  const full = variant === 'full';
  return (
    <g transform="rotate(-28 32 32)">
      {/* green leaf tops */}
      <path
        d="M32 5c-6 0-11 4-12 10 3-2 6-2 8 0-3 1-5 4-5 7 3-2 6-2 9-1 3-1 6-1 9 1 0-3-2-6-5-7 2-2 5-2 8 0-1-6-6-10-12-10z"
        fill={full ? '#5f8f3e' : '#f3efe4'}
        stroke={full ? '#3f6b28' : '#c9bfa9'}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* cabbage body */}
      <path
        d="M20 18c-4 6-6 15-5 24 1 9 7 17 17 17s16-8 17-17c1-9-1-18-5-24-3-3-8-4-12-4s-9 1-12 4z"
        fill={full ? '#c8261e' : '#fbf8f1'}
        stroke={full ? '#8f1712' : '#c9bfa9'}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* pale leaf ribs showing through the paste */}
      <path
        d="M32 17v40M25 20c-3 8-4 20-1 33M39 20c3 8 4 20 1 33"
        fill="none"
        stroke={full ? '#f6d9a8' : '#e2d9c6'}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      {full && (
        <>
          {/* chili flakes and paste highlights */}
          <path d="M21 34c3 1 5 0 6-2M37 30c2 2 5 2 7 0M22 46c3 0 4-2 5-3M37 47c2 1 5 0 6-2" fill="none" stroke="#e8483a" strokeWidth="2" strokeLinecap="round" />
          <circle cx="28" cy="27" r="1.2" fill="#7a0f0b" />
          <circle cx="36" cy="38" r="1.2" fill="#7a0f0b" />
          <circle cx="27" cy="50" r="1.1" fill="#7a0f0b" />
          <circle cx="41" cy="25" r="1" fill="#7a0f0b" />
          <circle cx="23" cy="40" r="1" fill="#f6d9a8" />
        </>
      )}
    </g>
  );
}
