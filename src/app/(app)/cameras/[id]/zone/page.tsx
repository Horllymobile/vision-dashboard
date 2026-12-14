"use client";

import { useParams, useRouter } from "next/navigation";
import {
  PointerEvent as RPointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useApp } from "@/components/AppShell";
import { api, errorText } from "@/lib/api";
import { timeAgo } from "@/lib/format";
import type { ZoneInfo, ZonePoint } from "@/lib/types";

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const same = (a: ZonePoint[], b: ZonePoint[] | null) =>
  JSON.stringify(a) === JSON.stringify(b ?? []);

export default function ZonePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { canManage, orgId } = useApp();
  const [info, setInfo] = useState<ZoneInfo | null>(null);
  const [points, setPoints] = useState<ZonePoint[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const loadedZone = useRef<ZonePoint[] | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef<number | null>(null);

  const load = useCallback(
    async (first = false) => {
      try {
        const z = await api<ZoneInfo>(`/v1/cameras/${id}/zone`);
        setInfo(z);
        if (first) {
          setPoints(z.zone ?? []);
          loadedZone.current = z.zone;
        }
        setError(null);
      } catch (e) {
        setError(errorText(e));
      }
    },
    [id],
  );

  useEffect(() => {
    load(true);
  }, [load, orgId]);

  const waiting =
    !!info &&
    (!info.snapshot_url ||
      (!!info.snapshot_requested_at &&
        (!info.snapshot_at ||
          new Date(info.snapshot_requested_at) > new Date(info.snapshot_at))));

  // Poll while we wait for the camera box to send a picture.
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => load(false), 3000);
    return () => clearInterval(t);
  }, [waiting, load]);

  const toPoint = (e: {
    clientX: number;
    clientY: number;
  }): ZonePoint | null => {
    const r = box.current?.getBoundingClientRect();
    if (!r || r.width === 0 || r.height === 0) return null;
    return [
      clamp((e.clientX - r.left) / r.width),
      clamp((e.clientY - r.top) / r.height),
    ];
  };

  function onBackgroundDown(e: RPointerEvent<HTMLDivElement>) {
    if (!canManage || e.button !== 0) return;
    const p = toPoint(e);
    if (!p) return;
    setPoints((cur) => (cur.length >= 20 ? cur : [...cur, p]));
    setSelected(points.length >= 20 ? null : points.length);
    setNote(null);
  }

  function onHandleDown(e: RPointerEvent<HTMLDivElement>, i: number) {
    e.stopPropagation();
    if (!canManage) return;
    dragging.current = i;
    setSelected(i);
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onHandleMove(e: RPointerEvent<HTMLDivElement>, i: number) {
    if (dragging.current !== i) return;
    const p = toPoint(e);
    if (p) setPoints((cur) => cur.map((q, k) => (k === i ? p : q)));
    setNote(null);
  }

  function onHandleUp(e: RPointerEvent<HTMLDivElement>) {
    dragging.current = null;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  }

  async function save(zone: ZonePoint[] | null) {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ zone: ZonePoint[] | null }>(
        `/v1/cameras/${id}/zone`,
        { method: "PUT", body: { zone } },
      );
      loadedZone.current = r.zone;
      if (!r.zone) setPoints([]);
      setSelected(null);
      setNote(
        r.zone
          ? "Saved. The camera box picks it up within about 30 seconds."
          : "Zone removed. The camera box goes back to its own setting (normally the whole picture).",
      );
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function newPicture() {
    setBusy(true);
    try {
      await api(`/v1/cameras/${id}/snapshot-request`, { method: "POST" });
      await load(false);
      setNote(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const dirty = !same(points, loadedZone.current);
  const poly = points.map(([x, y]) => `${x},${y}`).join(" ");

  return (
    <>
      <div className="page-head">
        <h1>Detection zone{info ? `: ${info.name}` : ""}</h1>
        <button onClick={() => router.push("/cameras")}>Back to cameras</button>
      </div>
      {error && (
        <div className="notice bad" style={{ marginBottom: 14 }}>
          {error}
        </div>
      )}
      {note && (
        <div className="notice info" style={{ marginBottom: 14 }}>
          {note}
        </div>
      )}

      <div className="panel">
        <p className="muted small" style={{ marginBottom: 12 }}>
          {canManage
            ? "Click the picture to place the corners of the area that matters. Drag a corner to move it. Only people and vehicles whose feet or wheels are inside the shaded area start an alert, so draw around the gate or yard and leave out the road."
            : "The shaded area is where this camera looks for people and vehicles."}
        </p>

        {info === null ? (
          <p className="muted">Loading…</p>
        ) : !info.snapshot_url ? (
          <div className="empty muted">
            <b>Waiting for a picture from the camera box…</b>
            It sends one on its next check-in (within about 30 seconds). Make
            sure the edge agent is running.
          </div>
        ) : (
          <>
            <div
              ref={box}
              className="zone-box"
              data-testid="zone-box"
              onPointerDown={onBackgroundDown}
              style={{ cursor: canManage ? "crosshair" : "default" }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={info.snapshot_url}
                alt="Latest camera picture"
                draggable={false}
                onError={() => load(false)}
              />
              <svg
                viewBox="0 0 1 1"
                preserveAspectRatio="none"
                className="zone-svg"
              >
                {points.length >= 3 && (
                  <polygon
                    points={poly}
                    className="zone-fill"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
                {points.length === 2 && (
                  <polyline
                    points={poly}
                    className="zone-line"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
              </svg>
              {points.map(([x, y], i) => (
                <div
                  key={i}
                  data-testid="zone-handle"
                  className={`zone-handle${selected === i ? " sel" : ""}`}
                  style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
                  onPointerDown={(e) => onHandleDown(e, i)}
                  onPointerMove={(e) => onHandleMove(e, i)}
                  onPointerUp={onHandleUp}
                  onPointerCancel={onHandleUp}
                />
              ))}
            </div>
            <p className="muted small" style={{ marginTop: 8 }}>
              Picture from {timeAgo(info.snapshot_at)}
              {waiting && " · asking the camera box for a new one…"}
            </p>
          </>
        )}

        {canManage && info && (
          <div className="row" style={{ marginTop: 14 }}>
            <button
              className="primary"
              disabled={busy || points.length < 3 || !dirty}
              onClick={() => save(points)}
            >
              Save zone
            </button>
            <button
              disabled={selected === null}
              onClick={() => {
                if (selected === null) return;
                setPoints((cur) => cur.filter((_, k) => k !== selected));
                setSelected(null);
              }}
            >
              Delete selected corner
            </button>
            <button
              disabled={points.length === 0}
              onClick={() => {
                setPoints((c) => c.slice(0, -1));
                setSelected(null);
              }}
            >
              Undo last corner
            </button>
            <button
              disabled={points.length === 0}
              onClick={() => {
                setPoints([]);
                setSelected(null);
              }}
            >
              Start over
            </button>
            <button disabled={busy || waiting} onClick={newPicture}>
              Take a new picture
            </button>
            {loadedZone.current && (
              <button
                className="danger"
                disabled={busy}
                onClick={() =>
                  confirm(
                    "Remove the zone from the dashboard? The camera box goes back to its own setting.",
                  ) && save(null)
                }
              >
                Remove zone
              </button>
            )}
          </div>
        )}
        {canManage && points.length > 0 && points.length < 3 && (
          <p className="muted small" style={{ marginTop: 8 }}>
            Place at least 3 corners.
          </p>
        )}
      </div>
    </>
  );
}
