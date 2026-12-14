"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp } from "@/components/AppShell";
import { api, errorText } from "@/lib/api";
import { timeAgo } from "@/lib/format";
import type { Camera } from "@/lib/types";

const STATUS: Record<
  Camera["status"],
  { label: string; cls: string; hint: string }
> = {
  online: { label: "Online", cls: "ok", hint: "" },
  no_video: {
    label: "No video",
    cls: "warn",
    hint: "The device is on, but the camera stream stopped. Check the camera power or cable.",
  },
  offline: {
    label: "Offline",
    cls: "bad",
    hint: "No signal from the device. Check power and internet at the site.",
  },
};

export default function CamerasPage() {
  const router = useRouter();
  const { orgId, canManage } = useApp();
  const [cams, setCams] = useState<Camera[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  async function removeCamera(c: Camera) {
    const ok = confirm(
      `Delete "${c.name}" and ALL its footage (clips and photos, including flagged ones)? This cannot be undone.\n\n` +
        "If the edge box still has this camera in its config, it will reappear on the next heartbeat. Remove it from the box first.",
    );
    if (!ok) return;
    try {
      await api(`/v1/cameras/${c.id}`, { method: "DELETE" });
      setCams((cur) => cur && cur.filter((x) => x.id !== c.id));
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }

  async function saveName(c: Camera) {
    setSaving(true);
    try {
      const r = await api<{ name: string }>(`/v1/cameras/${c.id}`, {
        method: "PATCH",
        body: { name: draft },
      });
      setCams(
        (cur) =>
          cur && cur.map((x) => (x.id === c.id ? { ...x, name: r.name } : x)),
      );
      setEditing(null);
      setError(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    let alive = true;
    const run = () =>
      api<Camera[]>("/v1/cameras")
        .then((c) => alive && (setCams(c), setError(null)))
        .catch((e) => alive && setError(errorText(e)));
    run();
    const t = setInterval(() => !document.hidden && run(), 15_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [orgId]);

  const problems = (cams ?? []).filter((c) => c.status !== "online").length;

  return (
    <>
      <div className="page-head">
        <h1>Cameras</h1>
        {cams && cams.length > 0 && (
          <span className={`pill ${problems ? "bad" : "ok"}`}>
            {problems ? `${problems} need attention` : "All online"}
          </span>
        )}
      </div>

      {error && (
        <div className="notice bad" style={{ marginBottom: 14 }}>
          {error}
        </div>
      )}

      {cams === null ? (
        <div className="empty muted">Loading…</div>
      ) : cams.length === 0 ? (
        <div className="panel empty">
          <b>No cameras yet</b>
          Cameras appear here automatically once the edge agent starts sending
          heartbeats. Create a device key in Settings first.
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
                      {editing === c.id ? (
                        <form
                          className="row"
                          onSubmit={(e) => {
                            e.preventDefault();
                            void saveName(c);
                          }}
                        >
                          <input
                            autoFocus
                            maxLength={100}
                            value={draft}
                            placeholder={c.external_id}
                            onChange={(e) => setDraft(e.target.value)}
                            aria-label="Camera name"
                          />
                          <button className="small-btn" disabled={saving}>
                            Save
                          </button>
                          <button
                            type="button"
                            className="small-btn"
                            onClick={() => setEditing(null)}
                          >
                            Cancel
                          </button>
                        </form>
                      ) : (
                        <>
                          <b>{c.name}</b>
                          {canManage && (
                            <button
                              className="small-btn"
                              style={{ marginLeft: 8 }}
                              onClick={() => {
                                setEditing(c.id);
                                setDraft(
                                  c.name === c.external_id ? "" : c.name,
                                );
                              }}
                            >
                              Rename
                            </button>
                          )}
                          <button
                            className="small-btn"
                            style={{ marginLeft: 6 }}
                            onClick={() => router.push(`/cameras/${c.id}/zone`)}
                          >
                            Zone
                          </button>
                          {canManage && (
                            <button
                              className="small-btn danger"
                              style={{ marginLeft: 6 }}
                              onClick={() => removeCamera(c)}
                            >
                              Delete
                            </button>
                          )}
                        </>
                      )}
                      {c.recording && (
                        <span className="pill warn" style={{ marginLeft: 8 }}>
                          recording
                        </span>
                      )}
                      {c.zone_set && (
                        <span className="pill" style={{ marginLeft: 8 }}>
                          zone set
                        </span>
                      )}
                      {s.hint && <div className="muted small">{s.hint}</div>}
                    </td>
                    <td>{c.site_name ?? "—"}</td>
                    <td>
                      <span className={`pill ${s.cls}`}>{s.label}</span>
                    </td>
                    <td className="muted">{timeAgo(c.last_seen_at)}</td>
                    <td className={c.pending_uploads > 0 ? "" : "muted"}>
                      {c.pending_uploads}
                    </td>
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
