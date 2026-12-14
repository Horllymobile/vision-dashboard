import { supabase } from './supabase';

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000').replace(/\/$/, '');
export const ORG_KEY = 'vision.org';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function activeOrg(): string | null {
  try {
    return localStorage.getItem(ORG_KEY);
  } catch {
    return null;
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const { data } = await supabase().auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    window.location.href = '/login';
    throw new ApiError(401, 'Not signed in');
  }

  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  const org = activeOrg();
  if (org) headers['X-Org-Id'] = org;
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: init.method ?? 'GET',
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, `Can't reach the API at ${API_URL}. Is vision-cloud running?`);
  }

  if (res.status === 401) {
    await supabase().auth.signOut();
    window.location.href = '/login';
    throw new ApiError(401, 'Session expired');
  }

  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* not JSON */
  }
  if (!res.ok) {
    const m = json?.message;
    throw new ApiError(res.status, Array.isArray(m) ? m.join('; ') : m ?? `Request failed (${res.status})`);
  }
  return json as T;
}

export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : 'Something went wrong';
}
