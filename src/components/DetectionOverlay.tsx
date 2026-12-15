"use client";

import { RefObject, useEffect, useRef } from "react";
import type { Detections } from "@/lib/types";

/**
 * Draws the boxes the camera box detected on top of the (untouched) video.
 * Frame i of the clip is shown at i / fps seconds, so the box list is looked up from the player's
 * current time. The video can be letterboxed inside the player, so boxes are placed on the real picture area.
 */
export default function DetectionOverlay({
  video,
  detections,
  enabled,
}: {
  video: RefObject<HTMLVideoElement | null>;
  detections: Detections;
  enabled: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const { fps, frames } = detections;
    let raf = 0;
    let lastKey = "";

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const v = video.current;
      const dpr = window.devicePixelRatio || 1;
      const W = Math.round(cv.clientWidth * dpr);
      const H = Math.round(cv.clientHeight * dpr);
      if (cv.width !== W || cv.height !== H) {
        cv.width = W;
        cv.height = H;
        lastKey = "";
      }
      const t = v ? v.currentTime : 0;
      const i = Math.floor(t * fps + 1e-3);
      const show =
        enabled && !!v && v.videoWidth > 0 && i >= 0 && i < frames.length;
      const key = `${W}x${H}:${show ? i : -1}:${v?.videoWidth ?? 0}`;
      if (key === lastKey) return;
      lastKey = key;

      const ctx = cv.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, W, H);
      if (!show || !v) return;

      // the area of the player that the picture really covers (object-fit: contain)
      const scale = Math.min(W / v.videoWidth, H / v.videoHeight);
      const pw = v.videoWidth * scale;
      const ph = v.videoHeight * scale;
      const ox = (W - pw) / 2;
      const oy = (H - ph) / 2;

      ctx.lineWidth = Math.max(2, 2 * dpr);
      ctx.font = `600 ${Math.round(12 * dpr)}px system-ui, sans-serif`;
      ctx.textBaseline = "middle";
      for (const [label, conf, x1, y1, x2, y2] of frames[i]) {
        const x = ox + x1 * pw;
        const y = oy + y1 * ph;
        const w = (x2 - x1) * pw;
        const h = (y2 - y1) * ph;
        ctx.strokeStyle = "#ef4444";
        ctx.strokeRect(x, y, w, h);

        const text = `${label} ${Math.round(conf * 100)}%`;
        const padX = 5 * dpr;
        const th = 17 * dpr;
        const tw = ctx.measureText(text).width + padX * 2;
        const ty = y - th >= oy ? y - th : y; // above the box when there is room, else inside its top edge
        ctx.fillStyle = "#ef4444";
        ctx.fillRect(x - ctx.lineWidth / 2, ty, tw, th);
        ctx.fillStyle = "#fff";
        ctx.fillText(
          text,
          x - ctx.lineWidth / 2 + padX,
          ty + th / 2 + dpr * 0.5,
        );
      }
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [video, detections, enabled]);

  return (
    <canvas
      ref={canvas}
      className="det-overlay"
      data-testid="det-overlay"
      aria-hidden="true"
    />
  );
}
