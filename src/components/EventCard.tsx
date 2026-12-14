import Link from 'next/link';
import { duration, labelChips, timeAgo } from '@/lib/format';
import type { EventItem } from '@/lib/types';

export function EventCard({ ev, onThumbError }: { ev: EventItem; onThumbError?: () => void }) {
  const chips = labelChips(ev.labels);
  return (
    <Link href={`/events/${ev.id}`} className="card">
      <div className="thumb">
        {ev.thumb_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={ev.thumb_url} alt="" loading="lazy" onError={onThumbError} />
        ) : null}
        <span className={`dot ${ev.status}`} title={ev.status} />
        <span className="dur">{duration(ev.duration_s)}</span>
      </div>
      <div className="card-body">
        <div className="card-title">{chips.length ? chips.join(', ') : 'Activity'} detected</div>
        <div className="muted small">
          {ev.camera_name ?? 'Camera'} · {timeAgo(ev.started_at)}
        </div>
        {ev.status === 'flagged' && (
          <div className="pills">
            <span className="pill bad">Flagged</span>
          </div>
        )}
      </div>
    </Link>
  );
}
