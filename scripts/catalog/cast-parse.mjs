// Linked names in the cast lists of a Wikipedia article (wikitext), in the order they appear.
// Returns "en|Article" / "ko|Article" strings.

const CAST_HEAD = {
  en: /^(?!.*\b(casting|timeline|changes|awards|ratings)\b).*\b(casts?|starring|characters|hosts?|presenters?|mcs?|members|panel(l?ists?)?|judges|mentors|appearances?|cameos?)\b/i,
  ko: /^(?!.*(후일담|비화|캐스팅.|하차|수상|논란|동시간대|시청률|제작)).*(출연|등장\s*인물|캐스팅|배역|주연|조연|성우|진행자?|멤버|패널|심사위원|카메오)/,
};
const BOX_FIELD = {
  en: /^\|\s*(starring|voices|presenter|host|judges)\s*=/i,
  ko: /^\|\s*(출연자?|출연진|주연|진행자?|성우|목소리)\s*=/,
};
const NOT_PERSON = /^(:?(file|image|category|wikipedia|help|파일|그림|분류|위키백과|[a-z]{2,3}):|#)/i;

export function castLinks(wikitext, wiki) {
  const found = [];
  // Links become ‹n›, so that a ":" or "-" inside a name cannot look like the "actor : role" separator.
  const text = wikitext
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<ref[^>]*\/>/gi, '')
    .replace(/<ref[\s\S]*?<\/ref>/gi, '')
    .replace(/\{\{\s*(?:ill|interlanguage link|llang)\s*\|([^{}|]*)((?:\|[^{}]*)?)\}\}/gi, (_, name, rest) => {
      const p = rest.split('|').map((s) => s.trim());
      const at = p.indexOf('ko');
      if (at < 0) return name;
      found.push(`ko|${p[at + 1] && !p[at + 1].includes('=') ? p[at + 1] : name.trim()}`);
      return `‹${found.length - 1}›`;
    })
    .replace(/\[\[([^[\]|]+)(?:\|[^[\]]*)?\]\]/g, (_, t) => {
      if (NOT_PERSON.test(t.trim())) return '';
      found.push(`${wiki}|${t.split('#')[0].replace(/_/g, ' ').trim()}`);
      return `‹${found.length - 1}›`;
    });
  const refs = (s) => [...s.matchAll(/‹(\d+)›/g)].map((m) => found[m[1]]);

  const out = [];
  let castLevel = 0; // heading depth of the cast section we are in, 0 = outside
  let skipLevel = 0;
  let inField = false;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const h = /^(=+)\s*(.*?)\s*=+$/.exec(line);
    if (h) {
      const level = h[1].length;
      inField = false;
      if (skipLevel && level <= skipLevel) skipLevel = 0;
      if (castLevel && level <= castLevel) castLevel = 0;
      if (!castLevel && CAST_HEAD[wiki].test(h[2])) castLevel = level;
      else if (castLevel && /casting|후일담|비화|캐스팅.|후보/i.test(h[2])) skipLevel ||= level;
      continue;
    }
    if (!castLevel) {
      if (BOX_FIELD[wiki].test(line)) inField = true;
      else if (/^(\|[^=|]*=|\}\}$)/.test(line) && !/^\|\s*‹/.test(line)) inField = false;
      if (inField) out.push(...refs(line));
      continue;
    }
    if (skipLevel || !/^([*#|!;]|‹|'''?‹)/.test(line)) continue; // prose and ":" descriptions
    if (/^[|!;]/.test(line)) { // table rows, "; role (actor)"
      out.push(...refs(line));
      continue;
    }
    // "* Actor as Role", "* 배우 : 역할 역 - 설명": names come before the separator, or right after it
    const cut = /\s+as\s|[:：]|\s[-–—]\s|\s역(?:\s|$)/.exec(line);
    const head = cut ? line.slice(0, cut.index) : line;
    const tail = cut ? line.slice(cut.index) : '';
    const first = refs(head);
    if (!first.length && /^[*#\s]*[^‹(]*$/.test(head) && /^[:：\s-]*‹/.test(tail)) first.push(...refs(tail).slice(0, 1));
    out.push(...first);
    // "(아역: 배우)" = the actor who played the role as a child
    for (const m of tail.matchAll(/(?:아역|어린|청년|노년|성인)[^)]*/g)) out.push(...refs(m[0]));
  }
  return [...new Set(out)];
}
