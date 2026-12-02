import baby from '../assets/levels/baby.png';
import child from '../assets/levels/child.png';
import teen from '../assets/levels/teen.png';
import adult from '../assets/levels/adult.png';
import sage from '../assets/levels/sage.png';
import elder from '../assets/kimchi-512.png';
import { levelFor, type LevelKey } from '../domain/level';

// The elder picture is not ready yet; the plain kimchi stands in until it is.
export const LEVEL_ART: Record<LevelKey, string> = { baby, child, teen, adult, elder, sage };

export function LevelCard({ count }: { count: number }) {
  const l = levelFor(count);
  return (
    <section className="level-card" aria-label={`Level ${l.level}, ${l.name}. ${count} titles.${l.next ? ` ${l.toNext} more to level ${l.next.level}.` : ''}`}>
      <img src={LEVEL_ART[l.key]} alt="" className="level-art" width={96} height={96} />
      <div className="level-body" aria-hidden="true">
        <p className="level-name">
          <span className="level-num">Lv.{l.level}</span> {l.name}
        </p>
        <div className="level-gauge">
          <div className="level-fill" style={{ width: `${Math.round(l.progress * 100)}%` }} />
        </div>
        <p className="level-sub">{l.next ? `${count} / ${l.next.from}` : `${count} · Max level`}</p>
      </div>
    </section>
  );
}
