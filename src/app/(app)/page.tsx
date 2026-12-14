"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { EventCard } from "@/components/EventCard";
import { useApp } from "@/components/AppShell";
import { api, errorText } from "@/lib/api";
import type { Camera, EventList, EventItem, EventStatus } from "@/lib/types";

const PAGE = 24;
const POLL_MS = 15_000;

export default function EventsPage() {
  const { orgId } = useApp();
  const [items, setItems] = useState<EventItem[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [cameras, setCameras] = useState<Camera[]>([]);
  const [status, setStatus] = useState<"" | EventStatus>("");
  const [cameraId, setCameraId] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fresh, setFresh] = useState(false); // newer events exist than the ones shown
  const pages = useRef(1);
  const firstId = useRef<string | null>(null);
  const lastThumbReload = useRef(0);

  const query = useCallback(
    (before?: string | null) => {
      const p = new URLSearchParams({ limit: String(PAGE) });
      if (status) p.set("status", status);
      if (cameraId) p.set("camera_id", cameraId);
      if (before) p.set("before", before);
      return `/v1/events?${p.toString()}`;
    },
    [status, cameraId],
  );

  const reload = useCallback(async () => {
    try {
      const r = await api<EventList>(query());
      setItems(r.items);
      setNext(r.next_before);
      firstId.current = r.items[0]?.id ?? null;
      pages.current = 1;
      setFresh(false);
      setError(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, [query]);

  // initial load + whenever filters change
  useEffect(() => {
    setLoading(true);
    reload();
  }, [reload, orgId]);

  useEffect(() => {
    api<Camera[]>("/v1/cameras")
      .then(setCameras)
      .catch(() => {});
  }, [orgId]);

  // Poll for new events. If the user has only page 1 open we refresh silently
  // (this also renews the signed thumbnail links); otherwise we show a banner.
  useEffect(() => {
    const t = setInterval(async () => {
      if (document.hidden) return;
      try {
        const r = await api<EventList>(query());
        const changed = (r.items[0]?.id ?? null) !== firstId.current;
        if (pages.current === 1) {
          setItems(r.items);
          setNext(r.next_before);
          firstId.current = r.items[0]?.id ?? null;
        } else if (changed) {
          setFresh(true);
        }
      } catch {
        /* keep showing what we have */
      }
    }, POLL_MS);
    return () => clearInterval(t);
  }, [query]);

  async function more() {
    if (!next) return;
    setLoadingMore(true);
    try {
      const r = await api<EventList>(query(next));
      setItems((cur) => [...cur, ...r.items]);
      setNext(r.next_before);
      pages.current += 1;
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoadingMore(false);
    }
  }

  // A thumbnail link expired (the page sat open for a while): fetch fresh ones, at most every 30 s.
  function thumbExpired() {
    if (Date.now() - lastThumbReload.current < 30_000) return;
    lastThumbReload.current = Date.now();
    reload();
  }

  const filtered = status !== "" || cameraId !== "";

  return (
    <>
      <div className="page-head">
        <h1>Events</h1>
        <div className="row">
          <select
            value={cameraId}
            onChange={(e) => setCameraId(e.target.value)}
            aria-label="Camera"
          >
            <option value="">All cameras</option>
            {cameras.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as "" | EventStatus)}
            aria-label="Status"
          >
            <option value="">Any status</option>
            <option value="new">New</option>
            <option value="reviewed">Reviewed</option>
            <option value="flagged">Flagged</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="notice bad" style={{ marginBottom: 14 }}>
          {error}
        </div>
      )}

      {fresh && (
        <div className="banner">
          <button className="primary" onClick={reload}>
            New events available · Show
          </button>
        </div>
      )}

      {loading ? (
        <div className="empty muted">Loading events…</div>
      ) : items.length === 0 ? (
        <div className="panel empty">
          <b>{filtered ? "No events match these filters" : "No events yet"}</b>
          {filtered
            ? "Try clearing the filters."
            : "When a camera detects a person or vehicle, the clip shows up here within seconds."}
        </div>
      ) : (
        <>
          <div className="grid">
            {items.map((ev) => (
              <EventCard key={ev.id} ev={ev} onThumbError={thumbExpired} />
            ))}
          </div>
          {next && (
            <div style={{ textAlign: "center", marginTop: 24 }}>
              <button onClick={more} disabled={loadingMore}>
                {loadingMore ? "Loading…" : "Load older events"}
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}
