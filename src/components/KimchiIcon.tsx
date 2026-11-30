import { useId } from 'react';
import { kimchiDefs, kimchiFull, kimchiSilhouette } from './kimchiArt';

/**
 * Storybook-style napa cabbage kimchi (original drawing, see kimchiArt.ts).
 * The same drawing is used for the splash screen, the app icon and the score.
 *
 * fill: 1 = full kimchi, 0.5 = half filled (from the left), 0 = empty (soft grey silhouette).
 */
export function KimchiIcon({ size = 48, fill = 1, title, className }: { size?: number; fill?: number; title?: string; className?: string }) {
  const uid = 'k' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const f = Math.max(0, Math.min(1, fill));
  const hidden = !title;
  const full = `<defs>${kimchiDefs(uid)}<clipPath id="${uid}-clip"><rect x="0" y="0" width="${64 * f}" height="64"/></clipPath></defs>`;
  const html =
    f >= 1
      ? full + kimchiFull(uid)
      : full + kimchiSilhouette('#ECE8E2') + (f > 0 ? `<g clip-path="url(#${uid}-clip)">${kimchiFull(uid)}</g>` : '');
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
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
