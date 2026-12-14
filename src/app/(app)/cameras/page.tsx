'use client';

import { useEffect, useState } from 'react';
import { useApp } from '@/components/AppShell';
import { api, errorText } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import type { Camera } from '@/lib/types';

const STATUS: Record<Camera['status'], { label: string; cls: string; hint: string }> = {
  online: { label: 'Online', cls: 'ok', hint: '' },
  no_video: { label: 'No video', cls: 'warn', hint: 'The device is on, but the camera stream stopped. Check the camera power or cable.' },
  offline: { label: 'Offline', cls: 'bad', hint: 'No signal from the device. Check power and internet at the site.' },
};

export default function CamerasPage() {
  const { orgId } = useApp();
  const [cams, setCams] = useState<Camera[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const run = () =>
      api<Camera[]>('/v1/cameras')
        .then((c) => alive && (setCams(c), setError(null)))
        .catch((e) => alive && setError(errorText(e)));
    run();
    const t = setInterval(() => !document.hidden && run(), 15_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [orgId]);

  const problems = (cams ?? []).filter((c) => c.status !== 'online').length;

  return (
    <>
      <div className="page-head">
        <h1>Cameras</h1>
        {cams && cams.length > 0 && (
          <span className={`pill ${problems ? 'bad' : 'ok'}`}>
            {problems ? `${problems} need attention` : 'All online'}
          </span>
        )}
      </div>

      {error && <div className="notice bad" style={{ marginBottom: 14 }}>{error}</div>}

      {cams === null ? (
        <div className="empty muted">Loading…</div>
      ) : cams.length === 0 ? (
        <div className="panel empty">
          <b>No cameras yet</b>
          Cameras appear here automatically once the edge agent starts sending heartbeats. Create a device key in Settings first.
        </div>
      ) : (
        <div className="panel table-wrap">
          <table>
            <thead>
              <tr>
                <th>Camera</th>
                <th>Site</th>
                <th>Status</th>
                <th>Last seen</th>
                <th>Queued uploads</th>
              </tr>
            </thead>
            <tbody>
              {cams.map((c) => {
                const s = STATUS[c.status];
                return (
                  <tr key={c.id}>
                    <td>
                      <b>{c.name}</b>
                      {c.recording && <span className="pill warn" style={{ marginLeft: 8 }}>recording</span>}
                      {s.hint && <div className="muted small">{s.hint}</div>}
                    </td>
                    <td>{c.site_name ?? '—'}</td>
                    <td>
                      <span className={`pill ${s.cls}`}>{s.label}</span>
                    </td>
                    <td className="muted">{timeAgo(c.last_seen_at)}</td>
                    <td className={c.pending_uploads > 0 ? '' : 'muted'}>{c.pending_uploads}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
