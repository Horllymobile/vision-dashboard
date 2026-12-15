"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  FormEvent,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { api, errorText, ORG_KEY } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import type { Me, Role } from "@/lib/types";

interface AppCtx {
  me: Me;
  orgId: string;
  role: Role;
  canManage: boolean;
}

const Ctx = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp must be used inside AppShell");
  return v;
}

const NAV: {
  href: string;
  label: string;
  ownerOnly?: boolean;
  manageOnly?: boolean;
}[] = [
  { href: "/", label: "Events" },
  { href: "/cameras", label: "Cameras" },
  { href: "/alerts", label: "Alerts" },
  { href: "/billing", label: "Billing", manageOnly: true },
  { href: "/team", label: "Team", ownerOnly: true },
  { href: "/settings", label: "Settings" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [email, setEmail] = useState("");
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setMe(await api<Me>("/v1/me"));
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    (async () => {
      const { data } = await supabase().auth.getSession();
      if (!data.session) {
        router.replace("/login");
        return;
      }
      setEmail(data.session.user.email ?? "");
      load();
    })().catch((e) => setError(errorText(e)));
  }, [router, load]);

  async function signOut() {
    await supabase().auth.signOut();
    router.replace("/login");
  }

  function switchOrg(id: string) {
    try {
      localStorage.setItem(ORG_KEY, id);
    } catch {
      /* ignore */
    }
    window.location.reload();
  }

  if (error && !me) {
    return (
      <div className="auth">
        <div className="panel" style={{ display: "grid", gap: 12 }}>
          <div className="notice bad">{error}</div>
          <div className="row">
            <button onClick={load}>Try again</button>
            <button onClick={signOut}>Sign out</button>
          </div>
        </div>
      </div>
    );
  }
  if (!me) return <div className="auth muted">Loading…</div>;

  const active = me.active_org;
  const activeName = me.memberships.find(
    (m) => m.org_id === active?.org_id,
  )?.name;

  return (
    <div className="shell">
      <aside className="side">
        <div className="brand">Vision</div>
        <nav className="nav">
          {NAV.filter(
            (n) =>
              (!n.ownerOnly || me.active_org?.role === "owner") &&
              (!n.manageOnly || me.active_org?.role !== "viewer"),
          ).map((n) => {
            const on =
              n.href === "/"
                ? pathname === "/" || pathname.startsWith("/events")
                : pathname.startsWith(n.href);
            return (
              <Link key={n.href} href={n.href} className={on ? "active" : ""}>
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="spacer" />
        {me.memberships.length > 1 && active && (
          <select
            value={active.org_id}
            onChange={(e) => switchOrg(e.target.value)}
            aria-label="Organisation"
          >
            {me.memberships.map((m) => (
              <option key={m.org_id} value={m.org_id}>
                {m.name ?? m.org_id.slice(0, 8)}
              </option>
            ))}
          </select>
        )}
        <div className="who">
          {activeName && (
            <div style={{ color: "var(--text)", fontWeight: 600 }}>
              {activeName}
            </div>
          )}
          {email}
        </div>
        <button onClick={signOut}>Sign out</button>
      </aside>
      <main className="main">
        {!active ? (
          <Onboarding onDone={load} />
        ) : (
          <Ctx.Provider
            value={{
              me,
              orgId: active.org_id,
              role: active.role,
              canManage: active.role !== "viewer",
            }}
          >
            {children}
          </Ctx.Provider>
        )}
      </main>
    </div>
  );
}

function Onboarding({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/v1/orgs", { method: "POST", body: { name } });
      onDone();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="panel"
      onSubmit={submit}
      style={{ maxWidth: 440, display: "grid", gap: 14 }}
    >
      <div>
        <h1>Set up your organisation</h1>
        <p className="muted small">
          This is the company or estate whose cameras you will monitor. You can
          add sites and devices next.
        </p>
      </div>
      {error && <div className="notice bad">{error}</div>}
      <label className="field">
        Organisation name
        <input
          required
          minLength={2}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Acme Logistics"
        />
      </label>
      <button className="primary" disabled={busy}>
        {busy ? "Creating…" : "Create organisation"}
      </button>
    </form>
  );
}
