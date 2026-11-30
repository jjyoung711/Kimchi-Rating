import kimchi from '../assets/kimchi-160.png';

/**
 * Simple drawings of a phone screen for the install guide (our own drawings, not real screenshots).
 * The button to press is circled in red with a "Tap" label.
 */
export type Scene =
  | 'ios-safari'
  | 'ios-share'
  | 'ios-more'
  | 'ios-sheet'
  | 'ios-confirm'
  | 'home'
  | 'and-chrome'
  | 'and-menu'
  | 'and-confirm';

const W = 260;
const H = 520;

function Ring({ x, y, r = 26, label = 'Tap', lx, ly }: { x: number; y: number; r?: number; label?: string; lx?: number; ly?: number }) {
  const tx = lx ?? x;
  const ty = ly ?? y - r - 26;
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="none" stroke="#e5392b" strokeWidth="4" />
      <circle className="mock-pulse" cx={x} cy={y} r={r} fill="none" stroke="#e5392b" strokeWidth="4" />
      <g transform={`translate(${tx} ${ty})`}>
        <rect x={-30} y={-15} width={60} height={30} rx={15} fill="#e5392b" />
        <text x={0} y={6} textAnchor="middle" fontSize="15" fontWeight="800" fill="#fff" fontFamily="Inter Variable, system-ui, sans-serif">
          {label}
        </text>
      </g>
    </g>
  );
}

function Page() {
  // A simple picture of the Kimchi Rating page.
  return (
    <g>
      <image href={kimchi} x={26} y={86} width={30} height={30} />
      <text x={62} y={107} fontSize="15" fontWeight="700" fill="#17130f" fontFamily="Georgia, serif">
        Kimchi Rating
      </text>
      <rect x={26} y={130} width={208} height={26} rx={13} fill="#f2f0ec" />
      <rect x={26} y={168} width={208} height={26} rx={10} fill="#f2f0ec" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <circle cx={40} cy={222 + i * 40} r={11} fill={i === 0 ? '#c7352a' : '#f6e1dd'} />
          <rect x={60} y={214 + i * 40} width={110 - i * 14} height={8} rx={4} fill="#d9d5cf" />
          <rect x={60} y={226 + i * 40} width={70} height={6} rx={3} fill="#ebe8e3" />
          <image href={kimchi} x={192} y={210 + i * 40} width={20} height={20} />
        </g>
      ))}
    </g>
  );
}

function Shade() {
  return <rect x={10} y={10} width={W - 20} height={H - 20} rx={28} fill="rgba(0,0,0,0.35)" />;
}

const font = 'Inter Variable, system-ui, sans-serif';

export function PhoneMock({ scene }: { scene: Scene }) {
  const ios = scene.startsWith('ios') || scene === 'home';
  return (
    <svg className="phone-mock" viewBox={`0 0 ${W} ${H}`} role="img" aria-hidden="true" focusable="false">
      <rect x={0} y={0} width={W} height={H} rx={38} fill="#1f1c19" />
      <rect x={10} y={10} width={W - 20} height={H - 20} rx={28} fill="#fff" />
      <clipPath id={`screen-${scene}`}>
        <rect x={10} y={10} width={W - 20} height={H - 20} rx={28} />
      </clipPath>
      <g clipPath={`url(#screen-${scene})`} fontFamily={font}>
        {scene === 'home' ? (
          <HomeScreen />
        ) : (
          <>
            {/* status bar */}
            <text x={34} y={36} fontSize="12" fontWeight="700" fill="#111">
              9:41
            </text>
            {!ios && <AndroidBar />}
            <Page />
            {ios && <SafariBar />}
            {scene === 'ios-safari' && <Ring x={130} y={427} r={0.01} label="Safari" ly={384} />}
            {scene === 'ios-safari' && <rect x={20} y={406} width={220} height={42} rx={14} fill="none" stroke="#e5392b" strokeWidth="4" />}
            {scene === 'ios-share' && <Ring x={130} y={478} r={22} lx={72} ly={478} />}
            {scene === 'ios-more' && <Ring x={218} y={479} r={22} />}
            {scene === 'ios-sheet' && <IosSheet />}
            {scene === 'ios-confirm' && <IosConfirm />}
            {scene === 'and-chrome' && <Ring x={222} y={62} r={20} ly={110} />}
            {scene === 'and-menu' && <AndroidMenu />}
            {scene === 'and-confirm' && <AndroidConfirm />}
          </>
        )}
      </g>
      {ios && <rect x={W / 2 - 40} y={H - 22} width={80} height={5} rx={2.5} fill="#111" opacity={scene === 'home' ? 0.5 : 0.85} />}
    </svg>
  );
}

function SafariBar() {
  return (
    <g>
      <rect x={10} y={398} width={W - 20} height={112} fill="#f7f6f4" />
      <rect x={24} y={410} width={212} height={34} rx={12} fill="#fff" stroke="#e4e1dc" />
      <text x={130} y={432} textAnchor="middle" fontSize="12" fill="#333">
        kimchirating.netlify.app
      </text>
      {/* toolbar: back, forward, share, book, tabs/more */}
      <g stroke="#1a73e8" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M44 472l-7 7 7 7" />
        <path d="M76 472l7 7-7 7" opacity=".35" />
        <path d="M121 477v-13M115 469l6-6 6 6M114 474h-3v15h20v-15h-3" transform="translate(9 0)" />
        <path d="M168 470c4-2 9-2 12 1 3-3 8-3 12-1v18c-4-2-9-2-12 1-3-3-8-3-12-1z" transform="translate(-6 0)" />
        <circle cx={211} cy={479} r={1.6} fill="#1a73e8" />
        <circle cx={218} cy={479} r={1.6} fill="#1a73e8" />
        <circle cx={225} cy={479} r={1.6} fill="#1a73e8" />
      </g>
    </g>
  );
}

function IosSheet() {
  const rows = ['Copy', 'Add to Reading List', 'Add Bookmark', 'Add to Home Screen', 'Find on Page'];
  return (
    <g>
      <Shade />
      <rect x={10} y={210} width={W - 20} height={300} rx={22} fill="#f2f1ef" />
      <rect x={W / 2 - 18} y={218} width={36} height={4} rx={2} fill="#c9c6c1" />
      <image href={kimchi} x={26} y={232} width={30} height={30} />
      <text x={64} y={244} fontSize="12" fontWeight="700" fill="#111">
        Kimchi Rating
      </text>
      <text x={64} y={259} fontSize="10" fill="#777">
        kimchirating.netlify.app
      </text>
      <rect x={22} y={276} width={216} height={210} rx={14} fill="#fff" />
      {rows.map((t, i) => (
        <g key={t}>
          {i > 0 && <rect x={36} y={276 + i * 42} width={202} height={1} fill="#ebe8e3" />}
          <text x={36} y={302 + i * 42} fontSize="13" fontWeight={t === 'Add to Home Screen' ? 800 : 500} fill="#111">
            {t}
          </text>
          {t === 'Add to Home Screen' && (
            <g stroke="#111" strokeWidth="1.8" fill="none">
              <rect x={206} y={289 + i * 42} width={18} height={18} rx={4} />
              <path d={`M215 ${293 + i * 42}v10M210 ${298 + i * 42}h10`} />
            </g>
          )}
        </g>
      ))}
      <rect x={26} y={276 + 3 * 42 + 3} width={208} height={38} rx={10} fill="none" stroke="#e5392b" strokeWidth="4" />
      <Ring x={130} y={276 + 3 * 42 + 22} r={0.01} lx={196} ly={276 + 3 * 42 - 14} />
    </g>
  );
}

function IosConfirm() {
  return (
    <g>
      <rect x={10} y={10} width={W - 20} height={H - 20} fill="#f2f1ef" />
      <text x={24} y={70} fontSize="11.5" fill="#1a73e8">
        Cancel
      </text>
      <text x={128} y={70} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#111">
        Add to Home Screen
      </text>
      <text x={226} y={70} textAnchor="end" fontSize="14" fontWeight="800" fill="#1a73e8">
        Add
      </text>
      <rect x={22} y={92} width={216} height={86} rx={14} fill="#fff" />
      <rect x={34} y={104} width={60} height={60} rx={14} fill="#fff" stroke="#ebe8e3" />
      <image href={kimchi} x={40} y={110} width={48} height={48} />
      <text x={106} y={128} fontSize="13" fontWeight="600" fill="#111">
        Kimchi Rating
      </text>
      <rect x={106} y={136} width={118} height={1} fill="#ebe8e3" />
      <text x={106} y={154} fontSize="10" fill="#888">
        kimchirating.netlify.app
      </text>
      <Ring x={214} y={65} r={22} lx={190} ly={118 + 92} />
    </g>
  );
}

function HomeScreen() {
  const colors = ['#cfe3f7', '#d9f0d2', '#f9e0c7', '#e6dcf6', '#f7d6dc', '#d3eeee', '#f3ecc6', '#dfe4ea'];
  return (
    <g>
      <rect x={10} y={10} width={W - 20} height={H - 20} fill="#e9eef4" />
      {Array.from({ length: 12 }).map((_, i) => {
        const c = i % 4;
        const r = Math.floor(i / 4);
        const x = 30 + c * 54;
        const y = 70 + r * 76;
        const mine = i === 9;
        return (
          <g key={i}>
            <rect x={x} y={y} width={42} height={42} rx={11} fill={mine ? '#fff' : colors[i % colors.length]} />
            {mine && <image href={kimchi} x={x + 4} y={y + 4} width={34} height={34} />}
            {mine ? (
              <text x={x + 21} y={y + 56} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#111">
                Kimchi Rating
              </text>
            ) : (
              <rect x={x + 8} y={y + 49} width={26} height={5} rx={2.5} fill="#c4cbd3" />
            )}
          </g>
        );
      })}
      <Ring x={30 + 1 * 54 + 21} y={70 + 2 * 76 + 24} r={34} label="Here!" lx={30 + 1 * 54 + 21} ly={70 + 2 * 76 + 100} />
    </g>
  );
}

function AndroidBar() {
  return (
    <g>
      <rect x={10} y={44} width={W - 20} height={38} fill="#fff" />
      <rect x={22} y={48} width={182} height={30} rx={15} fill="#f1f3f4" />
      <text x={36} y={67} fontSize="11.5" fill="#333">
        kimchirating.netlify.app
      </text>
      <circle cx={222} cy={56} r={2} fill="#333" />
      <circle cx={222} cy={63} r={2} fill="#333" />
      <circle cx={222} cy={70} r={2} fill="#333" />
    </g>
  );
}

function AndroidMenu() {
  const rows = ['New tab', 'History', 'Downloads', 'Bookmarks', 'Add to Home screen', 'Settings'];
  const hi = 4;
  return (
    <g>
      <rect x={10} y={10} width={W - 20} height={H - 20} fill="rgba(0,0,0,0.12)" />
      <rect x={86} y={48} width={160} height={rows.length * 40 + 16} rx={12} fill="#fff" stroke="#e4e1dc" />
      {rows.map((t, i) => (
        <text key={t} x={102} y={82 + i * 40} fontSize="12.5" fontWeight={i === hi ? 800 : 500} fill="#111">
          {t}
        </text>
      ))}
      <rect x={92} y={60 + hi * 40} width={148} height={32} rx={8} fill="none" stroke="#e5392b" strokeWidth="4" />
      <Ring x={160} y={76 + hi * 40} r={0.01} lx={166} ly={76 + hi * 40 + 44} />
    </g>
  );
}

function AndroidConfirm() {
  return (
    <g>
      <Shade />
      <rect x={28} y={190} width={204} height={150} rx={22} fill="#fff" />
      <text x={46} y={222} fontSize="15" fontWeight="700" fill="#111">
        Install app
      </text>
      <image href={kimchi} x={46} y={238} width={36} height={36} />
      <text x={92} y={254} fontSize="12" fontWeight="600" fill="#111">
        Kimchi Rating
      </text>
      <text x={92} y={270} fontSize="10" fill="#777">
        kimchirating.netlify.app
      </text>
      <text x={130} y={318} textAnchor="end" fontSize="13" fontWeight="600" fill="#1a73e8">
        Cancel
      </text>
      <text x={204} y={318} textAnchor="end" fontSize="14" fontWeight="800" fill="#1a73e8">
        Install
      </text>
      <Ring x={188} y={313} r={30} lx={188} ly={372} />
    </g>
  );
}
