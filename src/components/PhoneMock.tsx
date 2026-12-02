import kimchi from '../assets/kimchi-160.png';

/**
 * Simple drawings of a phone screen for the install guide (our own drawings, not real screenshots).
 * Button positions follow the current browsers (checked 2026-12-02):
 *  - iPhone Safari, iOS 26 default "Compact" layout: ••• next to the address bar at the bottom > Share > Add to Home Screen > Add.
 *  - Chrome on Android: ⋮ at the top right > Add to Home screen / Install app > Install.
 *  - Samsung Internet: ≡ at the bottom right > Add page to > Home screen > Add.
 * Only the item to tap is written out; the rest of each menu is drawn as grey lines.
 * The button to press is circled in red with a "Tap" label.
 */
export type Scene =
  | 'ios-safari'
  | 'ios-more'
  | 'ios-menu'
  | 'ios-sheet'
  | 'ios-confirm'
  | 'home'
  | 'and-chrome'
  | 'and-menu'
  | 'and-confirm'
  | 'sam-page'
  | 'sam-menu'
  | 'sam-addto'
  | 'sam-confirm';

const W = 260;
const H = 520;
const RED = '#e5392b';
const BLUE = '#1a73e8';
const font = 'Inter Variable, system-ui, sans-serif';

function Ring({ x, y, r = 24, label = 'Tap', lx, ly }: { x: number; y: number; r?: number; label?: string; lx?: number; ly?: number }) {
  const tx = lx ?? x;
  const ty = ly ?? y - r - 26;
  return (
    <g>
      {r > 1 && <circle cx={x} cy={y} r={r} fill="none" stroke={RED} strokeWidth="4" />}
      {r > 1 && <circle className="mock-pulse" cx={x} cy={y} r={r} fill="none" stroke={RED} strokeWidth="4" />}
      <g transform={`translate(${tx} ${ty})`}>
        <rect x={-30} y={-15} width={60} height={30} rx={15} fill={RED} />
        <text x={0} y={6} textAnchor="middle" fontSize="15" fontWeight="800" fill="#fff">
          {label}
        </text>
      </g>
    </g>
  );
}

/** A red box around a menu row, with the "Tap" label beside it. */
function RowRing({ x, y, w, h, lx, ly }: { x: number; y: number; w: number; h: number; lx: number; ly: number }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={10} fill="none" stroke={RED} strokeWidth="4" />
      <Ring x={0} y={0} r={0} lx={lx} ly={ly} />
    </g>
  );
}

function Page({ top = 86 }: { top?: number }) {
  // A simple picture of the Kimchi Rating page.
  return (
    <g>
      <image href={kimchi} x={26} y={top} width={30} height={30} />
      <text x={62} y={top + 21} fontSize="15" fontWeight="700" fill="#17130f" fontFamily="Georgia, serif">
        Kimchi Rating
      </text>
      <rect x={26} y={top + 44} width={208} height={26} rx={13} fill="#f2f0ec" />
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i}>
          <circle cx={40} cy={top + 100 + i * 40} r={11} fill={i === 0 ? '#c7352a' : '#f6e1dd'} />
          <rect x={60} y={top + 92 + i * 40} width={110 - (i % 3) * 14} height={8} rx={4} fill="#d9d5cf" />
          <rect x={60} y={top + 104 + i * 40} width={70} height={6} rx={3} fill="#ebe8e3" />
          <image href={kimchi} x={192} y={top + 88 + i * 40} width={20} height={20} />
        </g>
      ))}
    </g>
  );
}

function Shade({ o = 0.3 }: { o?: number }) {
  return <rect x={10} y={10} width={W - 20} height={H - 20} fill={`rgba(0,0,0,${o})`} />;
}

/** Grey placeholder for a menu row we don't need to read. */
function Ghost({ x, y, w }: { x: number; y: number; w: number }) {
  return <rect x={x} y={y - 5} width={w} height={8} rx={4} fill="#e2ded8" />;
}

function StatusBar({ dark = false }: { dark?: boolean }) {
  return (
    <text x={34} y={36} fontSize="12" fontWeight="700" fill={dark ? '#fff' : '#111'}>
      9:41
    </text>
  );
}

export function PhoneMock({ scene }: { scene: Scene }) {
  const ios = scene.startsWith('ios') || scene === 'home';
  const chrome = scene.startsWith('and');
  const samsung = scene.startsWith('sam');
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
        ) : scene === 'ios-confirm' ? (
          <IosConfirm />
        ) : (
          <>
            <StatusBar />
            {ios && (
              <>
                <Page top={56} />
                <SafariBar />
              </>
            )}
            {(chrome || samsung) && (
              <>
                <AddressBar dots={chrome} />
                <Page />
              </>
            )}
            {samsung && <SamsungBar />}

            {scene === 'ios-safari' && (
              <>
                <rect x={60} y={442} width={140} height={40} rx={20} fill="none" stroke={RED} strokeWidth="4" />
                <Ring x={0} y={0} r={0} label="Safari" lx={130} ly={414} />
              </>
            )}
            {scene === 'ios-more' && <Ring x={222} y={462} r={22} lx={210} ly={410} />}
            {scene === 'ios-menu' && <IosMenu />}
            {scene === 'ios-sheet' && <IosSheet />}

            {scene === 'and-chrome' && <Ring x={228} y={63} r={18} lx={214} ly={112} />}
            {scene === 'and-menu' && <AndroidMenu />}
            {scene === 'and-confirm' && <InstallDialog title="Install app" ok="Install" cx={190} />}

            {scene === 'sam-page' && <Ring x={224} y={478} r={20} lx={212} ly={428} />}
            {scene === 'sam-menu' && <SamsungMenu />}
            {scene === 'sam-addto' && <SamsungAddTo />}
            {scene === 'sam-confirm' && <InstallDialog title="Add to Home screen" ok="Add" cx={200} />}
          </>
        )}
      </g>
      {ios && <rect x={W / 2 - 40} y={H - 20} width={80} height={5} rx={2.5} fill="#111" opacity={scene === 'home' ? 0.5 : 0.85} />}
    </svg>
  );
}

/* ---------- iPhone, Safari on iOS 26 ---------- */

/** iOS 26 Compact layout: back button, the address field and ••• float at the bottom. */
function SafariBar() {
  return (
    <g>
      <rect x={10} y={424} width={W - 20} height={86} fill="#fff" opacity="0.92" />
      <circle cx={38} cy={462} r={18} fill="#f1f0ee" />
      <path d="M41 455l-7 7 7 7" stroke="#111" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <rect x={62} y={444} width={136} height={36} rx={18} fill="#f1f0ee" />
      <text x={130} y={466} textAnchor="middle" fontSize="11.5" fill="#222">
        kimchirating.netlify.app
      </text>
      <circle cx={222} cy={462} r={18} fill="#f1f0ee" />
      {[-7, 0, 7].map((d) => (
        <circle key={d} cx={222 + d} cy={462} r={2} fill="#111" />
      ))}
    </g>
  );
}

function ShareIcon({ x, y, c = '#111' }: { x: number; y: number; c?: string }) {
  return (
    <g stroke={c} strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" transform={`translate(${x} ${y})`}>
      <path d="M0 -8v10M-4 -4l4 -4 4 4M-4 -1h-2v9h12v-9h-2" />
    </g>
  );
}

/** The menu that opens from ••• : Share is at the top. */
function IosMenu() {
  const top = 196;
  return (
    <g>
      <Shade o={0.12} />
      <rect x={70} y={top} width={170} height={232} rx={22} fill="#fbfaf9" />
      <text x={86} y={top + 30} fontSize="13.5" fontWeight="800" fill="#111">
        Share
      </text>
      <ShareIcon x={220} y={top + 26} />
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i}>
          <rect x={86} y={top + 48 + i * 36} width={140} height={1} fill="#ebe8e3" />
          <Ghost x={86} y={top + 70 + i * 36} w={70 + ((i * 23) % 40)} />
          <rect x={214} y={top + 61 + i * 36} width={12} height={12} rx={3} fill="#e2ded8" />
        </g>
      ))}
      <RowRing x={76} y={top + 8} w={158} h={36} lx={110} ly={top - 22} />
      <circle cx={222} cy={462} r={18} fill="none" stroke="#bbb" strokeWidth="2" />
    </g>
  );
}

/** Share sheet: slide up, "Add to Home Screen" is in the list. */
function IosSheet() {
  const top = 150;
  const rowY = (i: number) => top + 130 + i * 38;
  const hi = 4;
  return (
    <g>
      <Shade />
      <rect x={10} y={top} width={W - 20} height={H - top} rx={24} fill="#f2f1ef" />
      <rect x={W / 2 - 18} y={top + 8} width={36} height={4} rx={2} fill="#c9c6c1" />
      <image href={kimchi} x={26} y={top + 22} width={30} height={30} />
      <text x={64} y={top + 34} fontSize="12" fontWeight="700" fill="#111">
        Kimchi Rating
      </text>
      <text x={64} y={top + 49} fontSize="10" fill="#777">
        kimchirating.netlify.app
      </text>
      {[0, 1, 2, 3, 4].map((i) => (
        <circle key={i} cx={42 + i * 44} cy={top + 86} r={16} fill="#e2ded8" />
      ))}
      <rect x={22} y={rowY(0) - 22} width={216} height={6 * 38} rx={14} fill="#fff" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <g key={i}>
          {i > 0 && <rect x={36} y={rowY(i) - 22} width={202} height={1} fill="#ebe8e3" />}
          {i === hi ? (
            <>
              <text x={36} y={rowY(i)} fontSize="13" fontWeight="800" fill="#111">
                Add to Home Screen
              </text>
              <g stroke="#111" strokeWidth="1.8" fill="none">
                <rect x={206} y={rowY(i) - 14} width={18} height={18} rx={4} />
                <path d={`M215 ${rowY(i) - 10}v10M210 ${rowY(i) - 5}h10`} />
              </g>
            </>
          ) : (
            <>
              <Ghost x={36} y={rowY(i) - 4} w={66 + ((i * 29) % 50)} />
              <rect x={210} y={rowY(i) - 12} width={12} height={12} rx={3} fill="#e2ded8" />
            </>
          )}
        </g>
      ))}
      <RowRing x={26} y={rowY(hi) - 22} w={208} h={36} lx={190} ly={rowY(hi) - 40} />
    </g>
  );
}

function IosConfirm() {
  return (
    <g>
      <rect x={10} y={10} width={W - 20} height={H - 20} fill="#f2f1ef" />
      <StatusBar />
      <text x={26} y={72} fontSize="12" fill={BLUE}>
        Cancel
      </text>
      <text x={128} y={72} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#111">
        Add to Home Screen
      </text>
      <text x={232} y={72} textAnchor="end" fontSize="14" fontWeight="800" fill={BLUE}>
        Add
      </text>
      <rect x={22} y={94} width={216} height={86} rx={14} fill="#fff" />
      <rect x={34} y={106} width={60} height={60} rx={14} fill="#fff" stroke="#ebe8e3" />
      <image href={kimchi} x={40} y={112} width={48} height={48} />
      <text x={106} y={130} fontSize="13" fontWeight="600" fill="#111">
        Kimchi Rating
      </text>
      <rect x={106} y={138} width={118} height={1} fill="#ebe8e3" />
      <text x={106} y={156} fontSize="10" fill="#888">
        kimchirating.netlify.app
      </text>
      {/* "Open as Web App" switch, on */}
      <rect x={22} y={192} width={216} height={44} rx={14} fill="#fff" />
      <text x={36} y={219} fontSize="12" fontWeight="600" fill="#111">
        Open as Web App
      </text>
      <rect x={188} y={203} width={38} height={22} rx={11} fill="#34c759" />
      <circle cx={215} cy={214} r={9} fill="#fff" />
      <Ring x={218} y={67} r={22} lx={170} ly={102} />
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

/* ---------- Android ---------- */

/** Address bar at the top. Chrome has ⋮ at its right; Samsung Internet keeps its menu at the bottom. */
function AddressBar({ dots }: { dots: boolean }) {
  return (
    <g>
      <rect x={10} y={44} width={W - 20} height={38} fill="#fff" />
      <rect x={22} y={48} width={dots ? 186 : 216} height={30} rx={15} fill="#f1f3f4" />
      <text x={38} y={67} fontSize="11.5" fill="#333">
        kimchirating.netlify.app
      </text>
      {dots && [-7, 0, 7].map((d) => <circle key={d} cx={228} cy={63 + d} r={2} fill="#333" />)}
    </g>
  );
}

/** Chrome's ⋮ menu: a row of small buttons on top, then a long list. */
function AndroidMenu() {
  const top = 46;
  const hi = 6;
  const rowY = (i: number) => top + 64 + i * 34;
  return (
    <g>
      <Shade o={0.12} />
      <rect x={66} y={top} width={180} height={rowY(9) - top} rx={14} fill="#fff" />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={80 + i * 32} y={top + 14} width={16} height={16} rx={4} fill="#d9d5cf" />
      ))}
      <rect x={66} y={top + 42} width={180} height={1} fill="#ebe8e3" />
      {Array.from({ length: 8 }).map((_, i) =>
        i === hi ? (
          <text key={i} x={84} y={rowY(i)} fontSize="12.5" fontWeight="800" fill="#111">
            Add to Home screen
          </text>
        ) : (
          <Ghost key={i} x={84} y={rowY(i) - 4} w={60 + ((i * 31) % 60)} />
        ),
      )}
      <RowRing x={72} y={rowY(hi) - 21} w={168} h={32} lx={110} ly={rowY(hi) + 36} />
    </g>
  );
}

/** Samsung Internet: the toolbar sits at the bottom, with ≡ (menu) at the far right. */
function SamsungBar() {
  return (
    <g>
      <rect x={10} y={454} width={W - 20} height={56} fill="#fff" />
      <rect x={10} y={454} width={W - 20} height={1} fill="#ebe8e3" />
      <g stroke="#333" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M40 471l-7 7 7 7" />
        <path d="M74 471l7 7-7 7" opacity=".35" />
        <path d="M112 480l9-8 9 8M115 478v9h12v-9" />
        <path d="M160 470l3 6 6 1-5 4 1 6-5-3-5 3 1-6-5-4 6-1z" />
        <rect x={184} y={470} width={16} height={16} rx={3} />
        <path d="M216 472h16M216 478h16M216 484h16" />
      </g>
    </g>
  );
}

/** Samsung Internet menu: a sheet of round buttons from the bottom. "Add page to" is one of them. */
function SamsungMenu() {
  const top = 300;
  const cell = (i: number) => ({ x: 44 + (i % 4) * 57, y: top + 52 + Math.floor(i / 4) * 70 });
  return (
    <g>
      <Shade />
      <rect x={10} y={top} width={W - 20} height={H - top} rx={24} fill="#fff" />
      <rect x={W / 2 - 18} y={top + 10} width={36} height={4} rx={2} fill="#c9c6c1" />
      {Array.from({ length: 8 }).map((_, i) => {
        const { x, y } = cell(i);
        const on = i === 0;
        return (
          <g key={i}>
            <circle cx={x} cy={y} r={17} fill={on ? '#eef2ff' : '#f1f0ee'} />
            {on ? (
              <>
                <path d={`M${x} ${y - 7}v14M${x - 7} ${y}h14`} stroke="#333" strokeWidth="2.2" strokeLinecap="round" />
                <text x={x} y={y + 32} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#111">
                  Add page to
                </text>
              </>
            ) : (
              <rect x={x - 16} y={y + 25} width={32} height={6} rx={3} fill="#e2ded8" />
            )}
          </g>
        );
      })}
      <Ring x={cell(0).x} y={cell(0).y} r={21} lx={cell(0).x + 30} ly={top - 22} />
    </g>
  );
}

/** "Add page to" opens a short list. Pick Home screen. */
function SamsungAddTo() {
  const top = 330;
  const rows = ['Bookmarks', 'Quick access', 'Home screen', 'Saved pages'];
  const hi = 2;
  return (
    <g>
      <Shade />
      <rect x={10} y={top} width={W - 20} height={H - top} rx={24} fill="#fff" />
      <text x={30} y={top + 32} fontSize="14" fontWeight="700" fill="#111">
        Add page to
      </text>
      {rows.map((t, i) =>
        i === hi ? (
          <text key={t} x={30} y={top + 68 + i * 34} fontSize="13" fontWeight="800" fill="#111">
            {t}
          </text>
        ) : (
          <Ghost key={t} x={30} y={top + 64 + i * 34} w={60 + i * 12} />
        ),
      )}
      <RowRing x={20} y={top + 47 + hi * 34} w={220} h={32} lx={196} ly={top + 18} />
    </g>
  );
}

/** The last box: Chrome says "Install app" > Install; Samsung Internet says "Add to Home screen" > Add. */
function InstallDialog({ title, ok, cx }: { title: string; ok: string; cx: number }) {
  return (
    <g>
      <Shade o={0.35} />
      <rect x={26} y={180} width={208} height={160} rx={24} fill="#fff" />
      <text x={44} y={214} fontSize="15" fontWeight="700" fill="#111">
        {title}
      </text>
      <image href={kimchi} x={44} y={232} width={36} height={36} />
      <text x={90} y={248} fontSize="12" fontWeight="600" fill="#111">
        Kimchi Rating
      </text>
      <text x={90} y={264} fontSize="10" fill="#777">
        kimchirating.netlify.app
      </text>
      <text x={150} y={318} textAnchor="end" fontSize="13" fontWeight="600" fill={BLUE}>
        Cancel
      </text>
      <text x={212} y={318} textAnchor="end" fontSize="14" fontWeight="800" fill={BLUE}>
        {ok}
      </text>
      <Ring x={cx} y={313} r={30} lx={cx} ly={374} />
    </g>
  );
}
