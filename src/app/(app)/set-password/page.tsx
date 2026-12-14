"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type State = "checking" | "ready" | "invalid";

/** Landing page for invite and password-reset links. The Supabase link signs the person in; here they choose a password. */
export default function SetPasswordPage() {
  const router = useRouter();
  const [state, setState] = useState<State>("checking");
  const [reason, setReason] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const problem = hash.get("error_description");
    (async () => {
      // supabase-js reads the tokens in the URL hash when the client starts.
      const { data } = await supabase().auth.getSession();
      if (data.session) setState("ready");
      else {
        setReason(problem ? problem.replace(/\+/g, " ") : null);
        setState("invalid");
      }
    })().catch(() => setState("invalid"));
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError("Use at least 8 characters.");
    if (password !== again) return setError("The two passwords do not match.");
    setBusy(true);
    try {
      const { error } = await supabase().auth.updateUser({ password });
      if (error) return setError(error.message);
      router.replace("/");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save the password",
      );
    } finally {
      setBusy(false);
    }
  }

  if (state === "checking")
    return <div className="auth muted">Checking your link…</div>;

  if (state === "invalid") {
    return (
      <div className="auth">
        <div className="panel" style={{ display: "grid", gap: 12 }}>
          <h1>This link no longer works</h1>
          <p className="muted small">
            Invite links work once and expire. {reason ? `(${reason}) ` : ""}Ask
            the person who invited you to send a new one, or{" "}
            <a href="/login">sign in</a> if you already have a password.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="auth">
      <form className="panel" onSubmit={submit}>
        <div>
          <h1>Choose your password</h1>
          <p className="muted small">
            You will use it with your email to sign in to the Vision dashboard.
          </p>
        </div>
        {error && <div className="notice bad">{error}</div>}
        <label className="field">
          New password
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <label className="field">
          Repeat password
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={again}
            onChange={(e) => setAgain(e.target.value)}
          />
        </label>
        <button className="primary" disabled={busy}>
          {busy ? "Saving…" : "Save and continue"}
        </button>
      </form>
    </div>
  );
}
