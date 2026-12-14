"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/AppShell";
import { api, errorText } from "@/lib/api";
import { timeAgo } from "@/lib/format";
import type { Member, Role } from "@/lib/types";

const ROLES: { value: Role; label: string; hint: string }[] = [
  { value: "viewer", label: "Viewer", hint: "Can watch events and cameras." },
  {
    value: "admin",
    label: "Admin",
    hint: "Viewer plus manage sites, devices, cameras and alerts.",
  },
  {
    value: "owner",
    label: "Owner",
    hint: "Admin plus manage the team and retention.",
  },
];

interface Invite {
  email: string;
  link: string | null;
  existing_account: boolean;
}

export default function TeamPage() {
  const { role, orgId } = useApp();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [newRole, setNewRole] = useState<Role>("viewer");
  const [busy, setBusy] = useState(false);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      setMembers(await api<Member[]>("/v1/members"));
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    if (role === "owner") load();
  }, [load, role, orgId]);

  if (role !== "owner")
    return <div className="notice info">Only owners can manage the team.</div>;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setCopied(false);
    setInvite(null);
    try {
      const r = await api<Invite>("/v1/members", {
        method: "POST",
        body: { email, role: newRole },
      });
      setInvite(r);
      setEmail("");
      await load();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function changeRole(m: Member, r: Role) {
    try {
      await api(`/v1/members/${m.user_id}`, {
        method: "PATCH",
        body: { role: r },
      });
      await load();
    } catch (err) {
      await load(); // put the select back to the saved role, then show why it was refused
      setError(errorText(err));
    }
  }

  async function remove(m: Member) {
    if (
      !confirm(
        `Remove ${m.email ?? "this person"} from your team? They will lose access immediately.`,
      )
    )
      return;
    try {
      await api(`/v1/members/${m.user_id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function newLink(m: Member) {
    try {
      const r = await api<{ link: string }>(`/v1/members/${m.user_id}/link`, {
        method: "POST",
      });
      setCopied(false);
      setInvite({
        email: m.email ?? "",
        link: r.link,
        existing_account: false,
      });
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      /* clipboard blocked; the link is still selectable */
    }
  }

  const whatsapp = (i: Invite) =>
    `https://wa.me/?text=${encodeURIComponent(`You have been added to our Vision dashboard. Open this link to set your password: ${i.link}`)}`;

  return (
    <>
      <div className="page-head">
        <h1>Team</h1>
      </div>
      {error && (
        <div className="notice bad" style={{ marginBottom: 14 }}>
          {error}
        </div>
      )}

      <div className="panel">
        <h2>Members</h2>
        {members === null ? (
          <p className="muted">Loading…</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Person</th>
                  <th>Role</th>
                  <th>Last sign-in</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.user_id}>
                    <td>
                      <b>{m.email ?? m.user_id.slice(0, 8)}</b>
                      {m.you && (
                        <span className="pill" style={{ marginLeft: 8 }}>
                          you
                        </span>
                      )}
                    </td>
                    <td>
                      <select
                        value={m.role}
                        onChange={(e) => changeRole(m, e.target.value as Role)}
                        aria-label={`Role for ${m.email ?? "member"}`}
                      >
                        {ROLES.map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="muted">
                      {m.last_sign_in_at ? timeAgo(m.last_sign_in_at) : "never"}
                    </td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      {!m.you && (
                        <button
                          className="small-btn"
                          onClick={() => newLink(m)}
                          title="Create a one-time link to set or reset their password"
                        >
                          Sign-in link
                        </button>
                      )}{" "}
                      <button
                        className="small-btn danger"
                        onClick={() => remove(m)}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="panel">
        <h2>Add a person</h2>
        <p className="muted small" style={{ marginBottom: 12 }}>
          Enter their email. If they are new, you get a one-time link to send
          them (WhatsApp, SMS or email) so they can set a password. If they
          already have an account, they just sign in and see your organisation.
        </p>
        <form onSubmit={submit} className="row">
          <input
            type="email"
            required
            placeholder="name@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <select
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as Role)}
            aria-label="Role"
          >
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          <button className="primary" disabled={busy}>
            Add
          </button>
        </form>
        <p className="muted small" style={{ marginTop: 8 }}>
          {ROLES.find((r) => r.value === newRole)?.hint}
        </p>

        {invite && (
          <div className="keybox">
            {invite.link ? (
              <>
                <b>
                  Link for {invite.email}. It works once and expires, so send it
                  now.
                </b>
                <div
                  className="mono"
                  style={{ margin: "8px 0", wordBreak: "break-all" }}
                >
                  {invite.link}
                </div>
                <div className="row">
                  <button
                    className="small-btn"
                    onClick={() => copy(invite.link!)}
                  >
                    {copied ? "Copied" : "Copy link"}
                  </button>
                  <button
                    className="small-btn"
                    onClick={() =>
                      window.open(whatsapp(invite), "_blank", "noopener")
                    }
                  >
                    Send via WhatsApp
                  </button>
                  <button className="small-btn" onClick={() => setInvite(null)}>
                    Done
                  </button>
                </div>
              </>
            ) : (
              <>
                <b>{invite.email} already has an account and now has access.</b>
                <div className="muted small" style={{ margin: "6px 0" }}>
                  They can sign in as usual. If they work in more than one
                  organisation, they switch from the sidebar.
                </div>
                <button className="small-btn" onClick={() => setInvite(null)}>
                  Done
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
}
