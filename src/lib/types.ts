export type Role = 'owner' | 'admin' | 'viewer';
export type EventStatus = 'new' | 'reviewed' | 'flagged';

export interface Membership {
  org_id: string;
  role: Role;
  name: string | null;
}

export interface Me {
  user_id: string;
  memberships: Membership[];
  active_org: { org_id: string; role: Role } | null;
}

export interface EventItem {
  id: string;
  site_id: string;
  camera_id: string;
  camera_name: string | null;
  started_at: string;
  duration_s: number;
  labels: Record<string, number>;
  best_conf: number | null;
  status: EventStatus;
  thumb_url: string | null;
}

export interface EventList {
  items: EventItem[];
  next_before: string | null;
}

/** [label, confidence, x1, y1, x2, y2], coordinates 0..1 of the frame */
export type DetectionBox = [string, number, number, number, number, number];

export interface Detections {
  fps: number;
  frames: DetectionBox[][];
}

export interface EventDetail extends EventItem {
  detections: Detections | null;
  clip_url: string | null;
  expires_in_s: number;
}

export interface Camera {
  id: string;
  site_id: string;
  site_name: string | null;
  name: string;
  external_id: string;
  status: 'online' | 'offline' | 'no_video';
  last_seen_at: string | null;
  recording: boolean;
  pending_uploads: number;
  zone_set: boolean;
}

export interface Site {
  id: string;
  name: string;
  address: string | null;
  timezone: string;
}

export interface Device {
  id: string;
  name: string;
  site_id: string;
  last_seen_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export interface AlertConfig {
  telegram_enabled: boolean;
  telegram_bot: string | null;
}

export interface AlertChannel {
  id: string;
  type: 'telegram' | 'webhook';
  name: string;
  site_id: string | null;
  enabled: boolean;
  labels: string[] | null;
  min_conf: number | null;
  active_hours: string;
  cooldown_s: number;
  last_error: string | null;
  target: string;
  status: 'active' | 'paused' | 'error' | 'waiting_for_link';
  link_expires_at: string | null;
}

export interface TelegramLink {
  id: string;
  link: string;
  group_link: string;
  command: string;
  expires_in_s: number;
}

export interface AlertDelivery {
  id: string;
  kind: 'event' | 'camera_offline' | 'camera_no_video' | 'camera_online' | 'test';
  status: 'pending' | 'sending' | 'sent' | 'failed';
  attempts: number;
  error: string | null;
  created_at: string;
  sent_at: string | null;
  title: string;
  event_id: string | null;
  channel_name: string;
  channel_type: 'telegram' | 'webhook' | null;
}

export interface Member {
  user_id: string;
  email: string | null;
  role: Role;
  added_at: string;
  last_sign_in_at: string | null;
  you: boolean;
}

export type ZonePoint = [number, number];

export interface ZoneInfo {
  camera_id: string;
  name: string;
  zone: ZonePoint[] | null;
  snapshot_url: string | null;
  snapshot_at: string | null;
  snapshot_requested_at: string | null;
}

export interface LedgerEntry {
  id: number;
  delta: number;
  balance_after: number;
  reason: 'topup' | 'export' | 'export_refund' | 'grant' | string;
  at: string;
  note: string | null;
}

export interface BillingInfo {
  balance: number;
  currency: string;
  export_price: number;
  packs: number[];
  payments_enabled: boolean;
  can_grant: boolean;
  ledger: LedgerEntry[];
}

export interface ExportStatus {
  exported: boolean;
  price: number;
  balance: number;
  has_clip: boolean;
}

export interface EvidenceReport {
  evidence_id: string;
  organisation: string | null;
  site: string | null;
  camera: string | null;
  event_id: string;
  started_at: string;
  ended_at: string;
  duration_s: number;
  detected: Record<string, number>;
  best_confidence: number | null;
  file_name: string;
  file_bytes: number;
  file_sha256: string;
  exported_at: string;
  exported_by: string | null;
}

export interface ExportResult {
  charged: number;
  balance: number;
  clip_url: string;
  filename: string;
  expires_in_s: number;
  report: EvidenceReport;
}