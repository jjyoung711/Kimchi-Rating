/** People this device has blocked (by their public ranking id). Their reviews are hidden here. */
const KEY = 'kimchi-rating:blocked';

export function blockedPeople(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function save(list: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

export function blockPerson(slug: string) {
  const all = blockedPeople();
  if (!all.includes(slug)) save([...all, slug]);
}

export function unblockAll() {
  save([]);
}
