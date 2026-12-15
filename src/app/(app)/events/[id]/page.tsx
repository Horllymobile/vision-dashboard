"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "@/components/AppShell";
import DetectionOverlay from "@/components/DetectionOverlay";
import { api, errorText } from "@/lib/api";
import { duration, fullDate, labelChips } from "@/lib/format";
import type { EventDetail, EventStatus } from "@/lib/types";

export default function EventPage() {
  const { id } = useParams<{ id: string }>();
  const { canManage } = useApp();
  const [ev, setEv] = useState<EventDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const [saving, setSaving] = useState(false);
  const asked = useRef<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [showBoxes, setShowBoxes] = useState(true);

  useEffect(() => {
    try {
      if (localStorage.getItem("vision.showBoxes") === "0") setShowBoxes(false);
    } catch {
      /* storage blocked: keep the default */
    }
  }, []);

  function toggleBoxes(on: boolean) {
    setShowBoxes(on);
    try {
      localStorage.setItem("vision.showBoxes", on ? "1" : "0");
    } catch {
      /* ignore */
    }
  }

  // Every load of this endpoint is written to the audit log, so we only call it once per visit
  // (and again only when the person asks for a fresh link after expiry).
  const load = useCallback(async () => {
    try {
      const d = await api<EventDetail>(`/v1/events/${id}`);
      setEv(d);
      setExpired(false);
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, [id]);

  useEffect(() => {
    if (asked.current === id) return;
    asked.current = id;
    load();
  }, [id, load]);

  useEffect(() => {
    if (!ev) return;
    const t = setTimeout(
      () => setExpired(true),
      Math.max(5, ev.expires_in_s - 20) * 1000,
    );
    return () => clearTimeout(t);
  }, [ev]);

  async function setStatus(status: EventStatus) {
    if (!ev) return;
    setSaving(true);
    try {
      await api(`/v1/events/${ev.id}`, { method: "PATCH", body: { status } });
      setEv({ ...ev, status });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSaving(false);
    }
  }

  const back = (
    <Link href="/" className="muted small">
      ← All events
    </Link>
  );

  if (!ev) {
    return (
      <>
        {back}
        {error ? (
          <div className="notice bad" style={{ marginTop: 14 }}>
            {error}
          </div>
        ) : (
          <div className="empty muted">Loading…</div>
        )}
      </>
    );
  }

  const chips = labelChips(ev.labels);
  return (
    <>
      {back}
      <div className="page-head" style={{ marginTop: 8 }}>
        <h1>{chips.length ? chips.join(", ") : "Activity"} detected</h1>
        <span
          className={`pill ${ev.status === "flagged" ? "bad" : ev.status === "reviewed" ? "ok" : ""}`}
        >
          {ev.status}
        </span>
      </div>

      {error && (
        <div className="notice bad" style={{ marginBottom: 14 }}>
          {error}
        </div>
      )}

      <div className="detail">
        <div>
          <div className="player">
            {expired ? (
              <div
                className="empty"
                style={{ color: "#aaa", paddingTop: "18%" }}
              >
                <b style={{ color: "#eee" }}>Video link expired</b>
                Links last {Math.round(ev.expires_in_s / 60)} minutes for
                security.
                <div style={{ marginTop: 12 }}>
                  <button className="primary" onClick={load}>
                    Get a fresh link
                  </button>
                </div>
              </div>
            ) : ev.clip_url ? (
              <>
                <video
                  ref={videoRef}
                  controls
                  autoPlay
                  muted
                  playsInline
                  preload="auto"
                  poster={ev.thumb_url ?? undefined}
                  src={ev.clip_url}
                />
                {ev.detections && (
                  <DetectionOverlay
                    video={videoRef}
                    detections={ev.detections}
                    enabled={showBoxes}
                  />
                )}
              </>
            ) : (
              <div className="empty">Clip unavailable</div>
            )}
          </div>
          {ev.detections && !expired && ev.clip_url && (
            <label
              className="row small"
              style={{ marginTop: 10, gap: 8, cursor: "pointer" }}
            >
              <input
                type="checkbox"
                checked={showBoxes}
                onChange={(e) => toggleBoxes(e.target.checked)}
              />
              Show detection boxes
            </label>
          )}
          <p className="muted small" style={{ marginTop: 10 }}>
            Opening this clip was recorded in the access log.
          </p>
        </div>

        <div className="panel">
          <h2>Details</h2>
          <dl className="kv">
            <dt>When</dt>
            <dd>{fullDate(ev.started_at)}</dd>
            <dt>Camera</dt>
            <dd>{ev.camera_name ?? "—"}</dd>
            <dt>Length</dt>
            <dd>{duration(ev.duration_s)}</dd>
            <dt>Detected</dt>
            <dd>{chips.join(", ") || "—"}</dd>
            <dt>Confidence</dt>
            <dd>
              {ev.best_conf != null
                ? `${Math.round(ev.best_conf * 100)}%`
                : "—"}
            </dd>
          </dl>

          {canManage && (
            <div className="row" style={{ marginTop: 18 }}>
              <button
                disabled={saving || ev.status === "reviewed"}
                onClick={() => setStatus("reviewed")}
              >
                Mark reviewed
              </button>
              <button
                className="danger"
                disabled={saving || ev.status === "flagged"}
                onClick={() => setStatus("flagged")}
              >
                Flag
              </button>
              {ev.status !== "new" && (
                <button disabled={saving} onClick={() => setStatus("new")}>
                  Reset
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
