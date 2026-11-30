import { KimchiIcon } from '../components/KimchiIcon';

export function Splash() {
  return (
    <div className="splash" role="status" aria-label="Kimchi Rating is opening">
      <KimchiIcon size={148} className="splash-art" />
      <p className="splash-title">Kimchi Rating</p>
      <p className="splash-sub">My K-Content Diary</p>
    </div>
  );
}
