"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "@/components/AppShell";
import { api, errorText } from "@/lib/api";
import { fullDate, naira } from "@/lib/format";
import type { BillingInfo } from "@/lib/types";

const REASON: Record<string, string> = {
  topup: "Top-up",
  export: "Evidence export",
  export_refund: "Refund",
  grant: "Credit added by Vision",
};

export default function BillingPage() {
  const { orgId } = useApp();
  const [info, setInfo] = useState<BillingInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    kind: "ok" | "info" | "bad";
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [gAmount, setGAmount] = useState("");
  const [gNote, setGNote] = useState("");
  const handled = useRef(false);

  const load = useCallback(async () => {
    try {
      setInfo(await api<BillingInfo>("/v1/billing"));
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  // Flutterwave sends the buyer back here with ?status=...&tx_ref=...; we confirm with the server, never from the URL alone.
  useEffect(() => {
    if (handled.current) return;
    handled.current = true;
    const q = new URLSearchParams(window.location.search);
    const ref = q.get("tx_ref");
    const status = q.get("status");
    if (!ref) {
      load();
      return;
    }
    window.history.replaceState(null, "", "/billing");
    if (status === "cancelled") {
      setNotice({
        kind: "info",
        text: "Payment cancelled. You have not been charged.",
      });
      load();
      return;
    }
    (async () => {
      setNotice({ kind: "info", text: "Confirming your payment…" });
      for (let i = 0; i < 6; i++) {
        try {
          const r = await api<{ status: string; balance: number }>(
            "/v1/billing/verify",
            { method: "POST", body: { tx_ref: ref } },
          );
          if (r.status === "successful") {
            setNotice({
              kind: "ok",
              text: "Payment received. Your credits have been added.",
            });
            break;
          }
          if (r.status === "failed") {
            setNotice({
              kind: "bad",
              text: "The payment did not go through. You have not been charged.",
            });
            break;
          }
          if (i === 5)
            setNotice({
              kind: "info",
              text: "Still waiting for the bank to confirm. Credits are added automatically once it does. Refresh in a minute.",
            });
        } catch (e) {
          setNotice({ kind: "bad", text: errorText(e) });
          break;
        }
        await new Promise((r) => setTimeout(r, 3000));
      }
      load();
    })();
  }, [load]);

  // The organisation switcher reloads the whole page, but keep the data honest if it ever changes in place.
  const lastOrg = useRef(orgId);
  useEffect(() => {
    if (lastOrg.current !== orgId) {
      lastOrg.current = orgId;
      load();
    }
  }, [orgId, load]);

  async function topup(amount: number) {
    setBusy(amount);
    setError(null);
    try {
      const r = await api<{ link: string }>("/v1/billing/topup", {
        method: "POST",
        body: { amount },
      });
      window.location.href = r.link;
    } catch (e) {
      setError(errorText(e));
      setBusy(null);
    }
  }

  async function grant(e: FormEvent) {
    e.preventDefault();
    try {
      await api("/v1/billing/grant", {
        method: "POST",
        body: { amount: Number(gAmount), note: gNote || undefined },
      });
      setGAmount("");
      setGNote("");
      setNotice({ kind: "ok", text: "Credits added." });
      await load();
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <>
      <div className="page-head">
        <h1>Billing</h1>
      </div>
      {error && (
        <div className="notice bad" style={{ marginBottom: 14 }}>
          {error}
        </div>
      )}
      {notice && (
        <div className={`notice ${notice.kind}`} style={{ marginBottom: 14 }}>
          {notice.text}
        </div>
      )}

      {!info ? (
        !error && <div className="empty muted">Loading…</div>
      ) : (
        <>
          <div className="panel">
            <h2>Credit balance</h2>
            <div style={{ fontSize: 34, fontWeight: 700, margin: "6px 0" }}>
              {naira(info.balance)}
            </div>
            <p className="muted small">
              Watching your cameras and viewing events is free. Credits are
              spent when you export an incident as evidence: a downloadable
              video with a report and file fingerprint. An export costs{" "}
              {naira(info.export_price)} per incident, and downloading the same
              incident again is free.
            </p>
          </div>

          <div className="panel">
            <h2>Add credits</h2>
            {info.payments_enabled ? (
              <>
                <div className="row">
                  {info.packs.map((p) => (
                    <button
                      key={p}
                      className="primary"
                      disabled={busy !== null}
                      onClick={() => topup(p)}
                    >
                      {busy === p ? "Opening checkout…" : naira(p)}
                    </button>
                  ))}
                </div>
                <p className="muted small" style={{ marginTop: 10 }}>
                  You pay on Flutterwave&apos;s secure page (card, bank transfer
                  or USSD). We never see your card details.
                </p>
              </>
            ) : (
              <div className="notice info">
                Online payment is not switched on yet. Contact Vision to add
                credits.
              </div>
            )}
          </div>

          {info.can_grant && (
            <div className="panel">
              <h2>Add credits by hand</h2>
              <p className="muted small" style={{ marginBottom: 10 }}>
                Only platform admins see this. Use it for bank transfers and
                pilots.
              </p>
              <form onSubmit={grant} className="row">
                <input
                  type="number"
                  min={1}
                  required
                  placeholder="Amount (₦)"
                  value={gAmount}
                  onChange={(e) => setGAmount(e.target.value)}
                />
                <input
                  placeholder="Note (optional)"
                  value={gNote}
                  onChange={(e) => setGNote(e.target.value)}
                />
                <button className="primary">Add</button>
              </form>
            </div>
          )}

          <div className="panel">
            <h2>History</h2>
            {info.ledger.length === 0 ? (
              <p className="muted">Nothing yet.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>When</th>
                      <th>What</th>
                      <th style={{ textAlign: "right" }}>Amount</th>
                      <th style={{ textAlign: "right" }}>Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {info.ledger.map((l) => (
                      <tr key={l.id}>
                        <td className="muted">{fullDate(l.at)}</td>
                        <td>
                          {REASON[l.reason] ?? l.reason}
                          {l.note && (
                            <span className="muted small"> · {l.note}</span>
                          )}
                        </td>
                        <td
                          style={{
                            textAlign: "right",
                            color: l.delta < 0 ? "var(--bad)" : "var(--ok)",
                            fontWeight: 600,
                          }}
                        >
                          {l.delta < 0 ? "−" : "+"}
                          {naira(Math.abs(l.delta))}
                        </td>
                        <td style={{ textAlign: "right" }}>
                          {naira(l.balance_after)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}
