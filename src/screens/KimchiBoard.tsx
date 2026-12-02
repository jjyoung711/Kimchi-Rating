import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BackBar } from './EntryForm';
import { Laurel } from '../components/Laurel';
import { LEVEL_ART } from '../components/LevelCard';
import { levelFor } from '../domain/level';
import { fetchKimchiBoard, type BoardRow } from '../state/community';
import { PullToRefresh } from '../components/PullToRefresh';

export function KimchiBoard() {
  const [rows, setRows] = useState<BoardRow[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = () =>
    fetchKimchiBoard(10)
      .then((r) => {
        setRows(r);
        setFailed(false);
      })
      .catch(() => setFailed(true));

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="page narrow page-enter">
      <BackBar title="Kimchi Board" />
      <PullToRefresh onRefresh={load} />
      <main id="main">
        {failed && !rows ? (
          <div className="board-empty">
            <button type="button" className="btn" onClick={() => void load()}>
              Try again
            </button>
          </div>
        ) : rows === null ? (
          <p className="board-empty" aria-busy="true" />
        ) : (
          <ol className="board" aria-label="Top 10 by titles added">
            {rows.map((r, i) => {
              const l = levelFor(r.titles);
              const place = r.rank <= 3 ? (r.rank as 1 | 2 | 3) : null;
              return (
                <li key={r.slug || i} className={`board-row${place ? ' is-top' : ''}${r.isMe ? ' is-me' : ''}`} style={{ animationDelay: `${i * 45}ms` }}>
                  <Link to={`/r/${r.slug}`} className="board-link">
                    <span className="board-rank">{place ? <Laurel place={place} size={58} /> : <span className="board-num">{r.rank}</span>}</span>
                    <img src={LEVEL_ART[l.key]} alt="" className="board-art" width={56} height={56} loading="lazy" />
                    <span className="board-who">
                      <span className="board-name">
                        {r.nickname}
                        {r.isMe && <span className="board-me">You</span>}
                      </span>
                      <span className="board-level">
                        Lv.{l.level} {l.name}
                      </span>
                    </span>
                    <span className="board-count">
                      <span className="n">{r.titles}</span>
                      <span className="u">{r.titles === 1 ? 'title' : 'titles'}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
      </main>
    </div>
  );
}
