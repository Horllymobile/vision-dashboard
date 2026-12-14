'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useApp } from '@/components/AppShell';
import { api, errorText } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import type { AlertChannel, AlertConfig, AlertDelivery, Site, TelegramLink } from '@/lib/types';

const LABELS = ['person', 'car', 'motorcycle', 'bus', 'truck'];
const CONF = [
  { v: '', t: 'Any' },
  { v: '0.5', t: '50%+' },
  { v: '0.6', t: '60%+' },
  { v: '0.7', t: '70%+' },
  { v: '0.8', t: '80%+' },
];

const STATUS_PILL: Record<AlertChannel['status'], { text: string; cls: string }> = {
  active: { text: 'Active', cls: 'ok' },
  paused: { text: 'Paused', cls: '' },
  error: { text: 'Problem', cls: 'bad' },
  waiting_for_link: { text: 'Waiting for Telegram', cls: 'warn' },
};

const KIND_TEXT: Record<AlertDelivery['kind'], string> = {
  event: 'Detection',
  camera_offline: 'Offline',
  camera_no_video: 'No video',
  camera_online: 'Recovered',
  test: 'Test',
};

function rulesText(c: AlertChannel): string {
  const parts = [c.labels && c.labels.length ? c.labels.join(', ') : 'anything detected'];
  if (c.min_conf != null) parts.push(`${Math.round(c.min_conf * 100)}%+ sure`);
  if (c.active_hours !== 'always') parts.push(c.active_hours.replace('-', '–'));
  parts.push(c.cooldown_s > 0 ? `max 1 per ${c.cooldown_s >= 120 ? `${Math.round(c.cooldown_s / 60)} min` : `${c.cooldown_s}s`} per camera` : 'no limit');
  return parts.join(' · ');
}

export default function AlertsPage() {
  const { orgId, canManage } = useApp();
  const [cfg, setCfg] = useState<AlertConfig | null>(null);
  const [channels, setChannels] = useState<AlertChannel[] | null>(null);
  const [deliveries, setDeliveries] = useState<AlertDelivery[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [link, setLink] = useState<TelegramLink | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showWebhook, setShowWebhook] = useState(false);
  const [whName, setWhName] = useState('');
  const [whUrl, setWhUrl] = useState('');
  const [secret, setSecret] = useState<{ name: string; value: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setChannels(await api<AlertChannel[]>('/v1/alerts/channels'));
      setDeliveries(await api<AlertDelivery[]>('/v1/alerts/deliveries?limit=15'));
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    if (!canManage) return;
    api<AlertConfig>('/v1/alerts/config').then(setCfg).catch((e) => setError(errorText(e)));
    api<Site[]>('/v1/sites').then(setSites).catch(() => {});
    load();
  }, [canManage, orgId, load]);

  // Poll: quickly while a Telegram link is waiting to be opened, slowly otherwise.
  const waiting = (channels ?? []).some((c) => c.status === 'waiting_for_link');
  useEffect(() => {
    if (!canManage) return;
    const t = setInterval(() => !document.hidden && load(), waiting ? 2000 : 10_000);
    return () => clearInterval(t);
  }, [canManage, waiting, load]);

  useEffect(() => {
    if (link && channels?.find((c) => c.id === link.id)?.status === 'active') {
      setLink(null);
      setNotice('Telegram connected. Send a test to see how alerts will look.');
    }
  }, [channels, link]);

  if (!canManage) {
    return (
      <>
        <div className="page-head"><h1>Alerts</h1></div>
        <div className="notice info">Ask an owner or admin to manage alerts.</div>
      </>
    );
  }

  async function run<T>(fn: () => Promise<T>): Promise<T | undefined> {
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function connectTelegram() {
    setNotice(null);
    const l = await run(() => api<TelegramLink>('/v1/alerts/telegram/link', { method: 'POST', body: {} }));
    if (l) {
      setLink(l);
      load();
    }
  }

  async function addWebhook(e: FormEvent) {
    e.preventDefault();
    const r = await run(() => api<AlertChannel & { secret: string }>('/v1/alerts/webhooks', { method: 'POST', body: { name: whName, url: whUrl } }));
    if (r) {
      setSecret({ name: r.name, value: r.secret });
      setWhName('');
      setWhUrl('');
      setShowWebhook(false);
      load();
    }
  }

  async function test(c: AlertChannel) {
    setNotice(null);
    const r = await run(() => api<{ ok: boolean; error?: string }>(`/v1/alerts/channels/${c.id}/test`, { method: 'POST' }));
    if (!r) return;
    if (r.ok) setNotice(`Test sent to “${c.name}”.`);
    else setError(r.error ?? 'The test failed');
    load();
  }

  async function patch(c: AlertChannel, body: object) {
    const r = await run(() => api(`/v1/alerts/channels/${c.id}`, { method: 'PATCH', body }));
    if (r) load();
    return !!r;
  }

  async function remove(c: AlertChannel) {
    if (!confirm(`Delete “${c.name}”? Alerts will stop going there.`)) return;
    const r = await run(() => api(`/v1/alerts/channels/${c.id}`, { method: 'DELETE' }));
    if (r) load();
  }

  const siteName = (id: string | null) => (id ? sites.find((s) => s.id === id)?.name ?? 'Site' : 'All sites');

  return (
    <>
      <div className="page-head">
        <h1>Alerts</h1>
        <div className="row">
          <button className="primary" disabled={busy || cfg?.telegram_enabled === false} onClick={connectTelegram}>
            Connect Telegram
          </button>
          <button disabled={busy} onClick={() => setShowWebhook((v) => !v)}>
            Add webhook
          </button>
        </div>
      </div>

      {error && <div className="notice bad" style={{ marginBottom: 14 }}>{error}</div>}
      {notice && <div className="notice ok" style={{ marginBottom: 14 }}>{notice}</div>}
      {cfg && !cfg.telegram_enabled && (
        <div className="notice info" style={{ marginBottom: 14 }}>
          Telegram is not set up on the server yet. Create a bot with @BotFather and add its token as <span className="mono">TELEGRAM_BOT_TOKEN</span> in the API settings.
        </div>
      )}

      {link && (
        <div className="panel" style={{ marginBottom: 16 }}>
          <h2>Finish connecting Telegram</h2>
          <ol style={{ margin: '0 0 12px', paddingLeft: 20, display: 'grid', gap: 6 }}>
            <li>Open the link below in Telegram and press <b>Start</b>.</li>
            <li>This page updates by itself when it is connected.</li>
          </ol>
          <div className="row">
            <a className="btn primary" href={link.link} target="_blank" rel="noreferrer" style={{ display: 'inline-block' }}>
              Open Telegram
            </a>
            <a className="btn" href={link.group_link} target="_blank" rel="noreferrer" style={{ display: 'inline-block' }}>
              Add to a group instead
            </a>
            <button onClick={() => setLink(null)}>Cancel</button>
          </div>
          <p className="muted small" style={{ marginTop: 10 }}>
            For a group, if nothing happens after adding the bot, send <span className="mono">{link.command}</span> in the group. The link works for {Math.round(link.expires_in_s / 60)} minutes.
          </p>
        </div>
      )}

      {showWebhook && (
        <form className="panel" onSubmit={addWebhook} style={{ marginBottom: 16, display: 'grid', gap: 12, maxWidth: 560 }}>
          <h2 style={{ margin: 0 }}>Add a webhook</h2>
          <p className="muted small">We send each alert as signed JSON to your URL. Use it to reach WhatsApp gateways, Slack, Zapier, n8n or your own system.</p>
          <label className="field">
            Name
            <input required value={whName} onChange={(e) => setWhName(e.target.value)} placeholder="e.g. Security desk" />
          </label>
          <label className="field">
            URL (https)
            <input required type="url" value={whUrl} onChange={(e) => setWhUrl(e.target.value)} placeholder="https://example.com/hooks/vision" />
          </label>
          <div className="row">
            <button className="primary" disabled={busy}>Create webhook</button>
            <button type="button" onClick={() => setShowWebhook(false)}>Cancel</button>
          </div>
        </form>
      )}

      {secret && (
        <div className="keybox" style={{ marginBottom: 16 }}>
          <b>Signing secret for “{secret.name}”. Copy it now, it won’t be shown again.</b>
          <div className="mono" style={{ margin: '8px 0' }}>{secret.value}</div>
          <p className="muted small">
            Each request has <span className="mono">X-Vision-Timestamp</span> and <span className="mono">X-Vision-Signature: v1=…</span>, an HMAC-SHA256 of <span className="mono">timestamp.body</span> using this secret.
          </p>
          <button className="small-btn" style={{ marginTop: 8 }} onClick={() => setSecret(null)}>Done</button>
        </div>
      )}

      <div className="panel">
        <h2>Where alerts go</h2>
        {channels === null ? (
          <p className="muted">Loading…</p>
        ) : channels.length === 0 ? (
          <div className="empty" style={{ padding: '28px 8px' }}>
            <b>No alert channels yet</b>
            Connect Telegram to get a message with a snapshot the moment a camera sees someone.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            {channels.map((c) => (
              <ChannelRow
                key={c.id}
                c={c}
                sites={sites}
                siteLabel={siteName(c.site_id)}
                open={editing === c.id}
                busy={busy}
                onToggleEdit={() => setEditing(editing === c.id ? null : c.id)}
                onTest={() => test(c)}
                onPatch={(b) => patch(c, b)}
                onRemove={() => remove(c)}
              />
            ))}
          </div>
        )}
        <p className="muted small" style={{ marginTop: 14 }}>
          Camera offline and no-video warnings are always sent to every active channel, whatever the rules say.
        </p>
      </div>

      <div className="panel">
        <h2>Recent alerts</h2>
        {deliveries.length === 0 ? (
          <p className="muted">Nothing sent yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>When</th><th>Alert</th><th>Sent to</th><th>Status</th></tr>
              </thead>
              <tbody>
                {deliveries.map((d) => (
                  <tr key={d.id}>
                    <td className="muted">{timeAgo(d.created_at)}</td>
                    <td>
                      <span className="pill" style={{ marginRight: 8 }}>{KIND_TEXT[d.kind]}</span>
                      {d.title}
                    </td>
                    <td className="muted">{d.channel_name}</td>
                    <td>
                      <span className={`pill ${d.status === 'sent' ? 'ok' : d.status === 'failed' ? 'bad' : 'warn'}`}>
                        {d.status === 'sent' ? 'Sent' : d.status === 'failed' ? 'Failed' : 'Sending…'}
                      </span>
                      {d.error && <div className="muted small">{d.error}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

function ChannelRow(props: {
  c: AlertChannel;
  sites: Site[];
  siteLabel: string;
  open: boolean;
  busy: boolean;
  onToggleEdit: () => void;
  onTest: () => void;
  onPatch: (b: object) => Promise<boolean>;
  onRemove: () => void;
}) {
  const { c } = props;
  const pill = STATUS_PILL[c.status];
  const linked = c.status !== 'waiting_for_link';

  const [labels, setLabels] = useState<string[]>(c.labels ?? []);
  const [conf, setConf] = useState(c.min_conf != null ? String(c.min_conf) : '');
  const [always, setAlways] = useState(c.active_hours === 'always');
  const [from, setFrom] = useState(c.active_hours === 'always' ? '22:00' : c.active_hours.split('-')[0]);
  const [to, setTo] = useState(c.active_hours === 'always' ? '06:00' : c.active_hours.split('-')[1]);
  const [cooldown, setCooldown] = useState(String(c.cooldown_s));
  const [siteId, setSiteId] = useState(c.site_id ?? '');

  async function save(e: FormEvent) {
    e.preventDefault();
    const ok = await props.onPatch({
      labels: labels.length ? labels : null,
      min_conf: conf === '' ? null : Number(conf),
      active_hours: always ? 'always' : `${from}-${to}`,
      cooldown_s: Math.max(0, Math.round(Number(cooldown) || 0)),
      site_id: siteId || null,
    });
    if (ok) props.onToggleEdit();
  }

  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 14 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <b>{c.name}</b>
          <span className="pill" style={{ marginLeft: 8 }}>{c.type === 'telegram' ? 'Telegram' : 'Webhook'}</span>
          <span className={`pill ${pill.cls}`} style={{ marginLeft: 6 }}>{pill.text}</span>
          <div className="muted small" style={{ marginTop: 4 }}>
            {c.target ? `${c.target} · ` : ''}{props.siteLabel}
          </div>
          {linked && <div className="muted small">{rulesText(c)}</div>}
          {c.last_error && <div className="small" style={{ color: 'var(--bad)', marginTop: 4 }}>{c.last_error}</div>}
        </div>
        <div className="row">
          {linked && <button className="small-btn" disabled={props.busy} onClick={props.onTest}>Send test</button>}
          {linked && <button className="small-btn" onClick={props.onToggleEdit}>{props.open ? 'Close' : 'Rules'}</button>}
          {linked && (
            <button className="small-btn" disabled={props.busy} onClick={() => props.onPatch({ enabled: !c.enabled })}>
              {c.enabled ? 'Pause' : 'Resume'}
            </button>
          )}
          <button className="small-btn danger" disabled={props.busy} onClick={props.onRemove}>Delete</button>
        </div>
      </div>

      {props.open && (
        <form onSubmit={save} style={{ marginTop: 14, display: 'grid', gap: 14, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
          <div>
            <div className="small muted" style={{ fontWeight: 600, marginBottom: 6 }}>Alert me about (none ticked = anything)</div>
            <div className="row">
              {LABELS.map((l) => (
                <label key={l} className="row" style={{ gap: 6 }}>
                  <input
                    type="checkbox"
                    checked={labels.includes(l)}
                    onChange={(e) => setLabels(e.target.checked ? [...labels, l] : labels.filter((x) => x !== l))}
                  />
                  {l}
                </label>
              ))}
            </div>
          </div>
          <div className="row" style={{ alignItems: 'flex-end' }}>
            <label className="field">
              Confidence
              <select value={conf} onChange={(e) => setConf(e.target.value)}>
                {CONF.map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}
              </select>
            </label>
            <label className="field">
              Max one alert per camera every (seconds)
              <input type="number" min={0} max={86400} value={cooldown} onChange={(e) => setCooldown(e.target.value)} style={{ width: 120 }} />
            </label>
            <label className="field">
              Site
              <select value={siteId} onChange={(e) => setSiteId(e.target.value)}>
                <option value="">All sites</option>
                {props.sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
          </div>
          <div className="row">
            <label className="row" style={{ gap: 6 }}>
              <input type="checkbox" checked={always} onChange={(e) => setAlways(e.target.checked)} />
              Alert at any time
            </label>
            {!always && (
              <>
                <span className="muted small">only between</span>
                <input type="time" value={from} onChange={(e) => setFrom(e.target.value)} />
                <span className="muted small">and</span>
                <input type="time" value={to} onChange={(e) => setTo(e.target.value)} />
                <span className="muted small">(site time)</span>
              </>
            )}
          </div>
          <div className="row">
            <button className="primary" disabled={props.busy}>Save rules</button>
          </div>
        </form>
      )}
    </div>
  );
}
