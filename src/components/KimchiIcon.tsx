import full from '../assets/kimchi-160.png';
import big from '../assets/kimchi-512.png';
import empty from '../assets/kimchi-empty-160.png';

/**
 * The Kimchi Rating character (a chubby, smiling napa cabbage kimchi).
 * The same picture is used for the splash screen, the logo, the app icon and every score.
 *
 * fill: 1 = full kimchi, 0.5 = left half filled, 0 = empty (soft grey).
 */
export function KimchiIcon({ size = 48, fill = 1, title, className }: { size?: number; fill?: number; title?: string; className?: string }) {
  const f = Math.max(0, Math.min(1, fill));
  const src = size > 120 ? big : full;
  return (
    <span
      className={`kimchi${className ? ' ' + className : ''}`}
      style={{ width: size, height: size }}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {f < 1 && <img src={empty} alt="" draggable={false} />}
      {f > 0 && <img src={src} alt="" draggable={false} style={f < 1 ? { clipPath: `inset(0 ${(1 - f) * 100}% 0 0)` } : undefined} />}
    </span>
  );
}
