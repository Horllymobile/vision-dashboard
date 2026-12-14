"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/AppShell";
import { api, errorText } from "@/lib/api";
import { timeAgo } from "@/lib/format";
import type { Device, Site } from "@/lib/types";

interface NewDevice {
  id: string;
  name: string;
  api_key: string;
}

export default function SettingsPage() {
  const { canManage, orgId } = useApp();
  const [sites, setSites] = useState<Site[] | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [siteName, setSiteName] = useState("");
  const [siteAddr, setSiteAddr] = useState("");
  const [devName, setDevName] = useState("");
  const [devSite, setDevSite] = useState("");
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<NewDevice | null>(null);
  const [copied, setCopied] = useState(false);
  const [retention, setRetention] = useState<number | null>(null);
  const [retInput, setRetInput] = useState("30");
  const [retSaved, setRetSaved] = useState(false);

  const load = useCallback(async () => {
    try {
      const s = await api<Site[]>("/v1/sites");
      setSites(s);
      setDevSite((cur) => cur || s[0]?.id || "");
      if (canManage) setDevices(await api<Device[]>("/v1/devices"));
      const r = await api<{ days: number }>("/v1/retention");
      setRetention(r.days);
      setRetInput(String(r.days));
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, [canManage]);

  useEffect(() => {
    load();
  }, [load, orgId]);

  async function addSite(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/v1/sites", {
        method: "POST",
        body: { name: siteName, address: siteAddr || undefined },
      });
      setSiteName("");
      setSiteAddr("");
      await load();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function addDevice(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setCopied(false);
    try {
      const d = await api<NewDevice>("/v1/devices", {
        method: "POST",
        body: { site_id: devSite, name: devName },
      });
      setCreated(d);
      setDevName("");
      await load();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function saveRetention(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setRetSaved(false);
    try {
      const days = Number(retInput);
      await api("/v1/retention", { method: "PUT", body: { days } });
      setRetention(days);
      setRetSaved(true);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function revoke(d: Device) {
    if (
      !confirm(
        `Revoke "${d.name}"? The edge box using this key will stop being able to upload.`,
      )
    )
      return;
    try {
      await api(`/v1/devices/${d.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      /* clipboard blocked; the key is still selectable */
    }
  }

  const siteName_ = (id: string) =>
    sites?.find((s) => s.id === id)?.name ?? "—";

  return (
    <>
      <div className="page-head">
        <h1>Settings</h1>
      </div>
      {error && (
        <div className="notice bad" style={{ marginBottom: 14 }}>
          {error}
        </div>
      )}

      <div className="panel">
        <h2>Sites</h2>
        {sites === null ? (
          <p className="muted">Loading…</p>
        ) : sites.length === 0 ? (
          <p className="muted">
            No sites yet. A site is one location with cameras, like an estate
            gate or a warehouse.
          </p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Address</th>
                  <th>Timezone</th>
                </tr>
              </thead>
              <tbody>
                {sites.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <b>{s.name}</b>
                    </td>
                    <td className="muted">{s.address ?? "—"}</td>
                    <td className="muted">{s.timezone}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {canManage && (
          <form onSubmit={addSite} className="row" style={{ marginTop: 14 }}>
            <input
              required
              placeholder="Site name"
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
            />
            <input
              placeholder="Address (optional)"
              value={siteAddr}
              onChange={(e) => setSiteAddr(e.target.value)}
            />
            <button className="primary" disabled={busy}>
              Add site
            </button>
          </form>
        )}
      </div>

      <div className="panel">
        <h2>Data retention</h2>
        <p className="muted small" style={{ marginBottom: 12 }}>
          Clips and photos older than this are deleted automatically, every
          hour. Events marked <b>flagged</b> are kept until you change their
          status. The access log of who viewed footage is always kept.
        </p>
        {retention === null ? (
          <p className="muted">Loading…</p>
        ) : canManage ? (
          <form onSubmit={saveRetention} className="row">
            <input
              type="number"
              min={1}
              max={3650}
              required
              value={retInput}
              onChange={(e) => {
                setRetInput(e.target.value);
                setRetSaved(false);
              }}
              aria-label="Days to keep footage"
              style={{ maxWidth: 120 }}
            />
            <span className="muted">days</span>
            <button
              className="primary"
              disabled={busy || Number(retInput) === retention}
            >
              Save
            </button>
            {retSaved && <span className="muted small">Saved</span>}
          </form>
        ) : (
          <p>
            Footage is kept for <b>{retention}</b> days.
          </p>
        )}
      </div>

      {canManage ? (
        <div className="panel">
          <h2>Edge devices</h2>
          <p className="muted small" style={{ marginBottom: 12 }}>
            Each box that runs the edge agent needs its own key. Put it in the
            agent as <span className="mono">API_KEY</span>.
          </p>

          {devices.length > 0 && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Site</th>
                    <th>Last seen</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {devices.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <b>{d.name}</b>
                        {d.revoked_at && (
                          <span className="pill bad" style={{ marginLeft: 8 }}>
                            revoked
                          </span>
                        )}
                      </td>
                      <td className="muted">{siteName_(d.site_id)}</td>
                      <td className="muted">{timeAgo(d.last_seen_at)}</td>
                      <td style={{ textAlign: "right" }}>
                        {!d.revoked_at && (
                          <button
                            className="small-btn danger"
                            onClick={() => revoke(d)}
                          >
                            Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {sites && sites.length > 0 ? (
            <form
              onSubmit={addDevice}
              className="row"
              style={{ marginTop: 14 }}
            >
              <input
                required
                placeholder="Device name, e.g. Gate mini PC"
                value={devName}
                onChange={(e) => setDevName(e.target.value)}
              />
              <select
                value={devSite}
                onChange={(e) => setDevSite(e.target.value)}
                aria-label="Site"
              >
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <button className="primary" disabled={busy}>
                Create device key
              </button>
            </form>
          ) : (
            <p className="muted small" style={{ marginTop: 12 }}>
              Add a site first, then you can create a device key for it.
            </p>
          )}

          {created && (
            <div className="keybox">
              <b>
                Key for “{created.name}”. Copy it now, it won’t be shown again.
              </b>
              <div className="mono" style={{ margin: "8px 0" }}>
                {created.api_key}
              </div>
              <div className="row">
                <button
                  className="small-btn"
                  onClick={() => copy(created.api_key)}
                >
                  {copied ? "Copied" : "Copy key"}
                </button>
                <button className="small-btn" onClick={() => setCreated(null)}>
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="notice info">
          Ask an owner or admin to manage devices.
        </div>
      )}
    </>
  );
}
