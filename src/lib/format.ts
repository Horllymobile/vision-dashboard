const PLURAL: Record<string, string> = {
  person: 'people',
  bus: 'buses',
};
const SINGLE: Record<string, string> = {
  person: 'person',
  car: 'car',
  motorcycle: 'motorcycle',
  bus: 'bus',
  truck: 'truck',
};

/** {person: 2, car: 1} -> ["2 people", "1 car"] */
export function labelChips(labels: Record<string, number>): string[] {
  return Object.entries(labels)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => {
      const one = SINGLE[k] ?? k;
      const many = PLURAL[k] ?? `${one}s`;
      return `${n} ${n === 1 ? one : many}`;
    });
}

export function timeAgo(iso: string | null, now = Date.now()): string {
  if (!iso) return 'never';
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 10) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  return `${d} d ago`;
}

export function fullDate(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function duration(s: number): string {
  const r = Math.round(s);
  return r < 60 ? `${r}s` : `${Math.floor(r / 60)}m ${r % 60}s`;
}
