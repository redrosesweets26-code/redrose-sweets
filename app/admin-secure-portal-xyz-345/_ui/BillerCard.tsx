"use client";

// "Who is billing" — signing on and off lives in Settings (the sidebar), and
// the two billing panels (the shop's POS and wholesale) only SHOW who is on.
//
// The problem it solves: two people work the counter and share one panel
// login. Without this every bill would read as the owner's, and nothing would
// stop one of them putting his takings under the other's name.
//
// How it works:
//   * Nobody is signed on until somebody picks their name AND types their own
//     password (BILLERS on the server). One of them cannot switch the till into
//     the other's name, because he does not have the other's password.
//   * Once on, it stays on — bill after bill, on both billing panels, no
//     password again.
//   * "Sign off" needs no password: handing the counter over is not a
//     privilege. It then STAYS off until the next person signs on, so the till
//     is never quietly left in the last person's name.
//   * No name signed on → nothing can be billed, on either panel. Trying to
//     save a bill opens a dialog that sends you to Settings; the bill you were
//     building is left exactly as it was. The server refuses the bill as well
//     (app/api/db/route.ts), so this is a rule and not a reminder.

import { useState } from "react";
import { useAdmin } from "./Store";
import { Btn, Icon, Modal, cx } from "./kit";

/* ------------------------------------------------------------------------
   Settings → Who is billing
   ------------------------------------------------------------------------ */
export default function BillerSettings() {
  const { biller, signInBiller, signOutBiller, toast } = useAdmin();
  const [name, setName] = useState("");
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const pick = (n: string) => {
    setName((cur) => (cur === n ? "" : n));
    setPw("");
    setErr("");
  };

  const submit = async () => {
    if (busy || !name || !pw) return;
    setBusy(true);
    setErr("");
    const r = await signInBiller(name, pw);
    setBusy(false);
    if (!r.ok) {
      setErr(r.error ?? "Could not sign you in.");
      setPw("");
      return;
    }
    toast({ kind: "ok", title: `Billing as ${name}`, body: "Shop billing and wholesale billing are both open." });
    setName("");
    setPw("");
  };

  const signOff = async () => {
    const was = biller.current;
    setBusy(true);
    await signOutBiller();
    setBusy(false);
    setName("");
    setPw("");
    setErr("");
    toast({ kind: "info", title: `${was ?? "Biller"} signed off`, body: "Nothing can be billed until somebody signs in again." });
  };

  if (biller.loading) {
    return (
      <div className="rounded-2xl border border-slate-100 bg-slate-50/70 px-4 py-3 text-[13px] text-slate-400">
        Checking who is on the till…
      </div>
    );
  }

  /* ---------- signed on ---------- */
  if (biller.current) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-emerald-200 bg-emerald-50/70 px-4 py-3.5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-500 text-white">
          <Icon name="users" size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[14.5px] text-emerald-950">Billing as {biller.current}</b>
          <span className="block text-[12.5px] text-emerald-800">
            Every bill — shop and wholesale — is saved under this name.
          </span>
        </span>
        <Btn size="sm" kind="dark" icon="logout" disabled={busy} onClick={signOff}>
          {busy ? "…" : "Sign off"}
        </Btn>
      </div>
    );
  }

  /* ---------- nobody on ---------- */
  if (!biller.names.length) {
    return (
      <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-[12.5px] text-amber-900">
        <b>No billers are set up.</b> Nothing can be billed until
        <code className="mx-1 rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">BILLERS</code>
        is set in the environment.
      </div>
    );
  }

  return (
    <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/80 px-4 py-3.5">
      <p className="flex items-center gap-1.5 text-[13.5px] font-bold text-amber-950">
        <span className="adm-pulse h-2 w-2 shrink-0 rounded-full bg-amber-500" />
        Nobody is billing — pick your name
      </p>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {biller.names.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => pick(n)}
            className={cx(
              "h-9 max-w-full truncate rounded-full px-3.5 text-[12.5px] font-bold transition",
              name === n ? "bg-slate-900 text-white shadow" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50",
            )}
          >
            {n}
          </button>
        ))}
      </div>

      {name ? (
        <div className="adm-in mt-2.5 flex gap-1.5">
          <span className="relative min-w-0 flex-1">
            <input
              type={show ? "text" : "password"}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-3 pr-9 text-[13.5px] text-slate-900 outline-none focus:border-slate-400"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void submit();
                }
              }}
              placeholder={`${name}'s password`}
              aria-label={`${name}'s password`}
              autoComplete="off"
              autoFocus
              disabled={busy}
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              className="absolute inset-y-0 right-0 grid w-9 place-items-center text-slate-400 hover:text-slate-700"
              aria-label={show ? "Hide password" : "Show password"}
              aria-pressed={show}
              tabIndex={-1}
            >
              <Icon name={show ? "eyeoff" : "eye"} size={15} />
            </button>
          </span>
          <button
            type="button"
            disabled={busy || !pw}
            onClick={submit}
            className="h-10 shrink-0 rounded-lg bg-red-600 px-4 text-[13px] font-bold text-white transition hover:bg-red-700 disabled:opacity-45"
          >
            {busy ? "…" : "Sign in"}
          </button>
        </div>
      ) : (
        <p className="mt-2 text-[12px] text-amber-800">
          Shop billing and wholesale billing stay closed until somebody signs in.
        </p>
      )}

      {err && (
        <p className="mt-2 text-[12px] font-bold text-red-700" role="alert">
          {err}
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------------
   The one-line status on both billing panels. Signing on and off happens in
   Settings; this only says who is on, and opens Settings to change it.
   ------------------------------------------------------------------------ */
export function BillerStrip() {
  const { biller, openSettings } = useAdmin();

  if (biller.loading) {
    return (
      <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-[12px] text-slate-400">
        Checking who is on the till…
      </div>
    );
  }

  if (biller.current) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2">
        <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
        <span className="min-w-0 flex-1 truncate text-[12.5px] text-emerald-900">
          Billing as <b className="font-bold">{biller.current}</b>
        </span>
        <button
          type="button"
          onClick={openSettings}
          className="shrink-0 rounded-lg px-2 py-1 text-[11.5px] font-bold text-emerald-800 underline-offset-2 hover:bg-emerald-100 hover:underline"
        >
          Change
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2">
      <span className="adm-pulse h-2 w-2 shrink-0 rounded-full bg-amber-500" />
      <span className="min-w-0 flex-1 text-[12.5px] text-amber-950">
        <b>Nobody is billing.</b> Sign in under Settings → Who is billing.
      </span>
      <button
        type="button"
        onClick={openSettings}
        className="flex shrink-0 items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-[11.5px] font-bold text-white hover:bg-amber-600"
      >
        <Icon name="sliders" size={13} /> Settings
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------------
   Shown when somebody tries to save a bill with nobody signed in. Nothing on
   the bill is touched — Settings is a dialog over the same page, so once a
   name is signed in they close it and carry on with the same bill.
   ------------------------------------------------------------------------ */
export function NoBillerModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { openSettings } = useAdmin();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Who is billing?"
      footer={
        <>
          <Btn onClick={onClose}>Not now</Btn>
          <Btn
            kind="red"
            icon="sliders"
            onClick={() => {
              onClose();
              openSettings();
            }}
          >
            Open Settings
          </Btn>
        </>
      }
    >
      <div className="grid gap-3 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-amber-50 text-amber-600">
          <Icon name="key" size={26} />
        </span>
        <p className="text-[15px] font-bold text-slate-900">Nobody is signed in as the biller</p>
        <p className="text-[13.5px] leading-relaxed text-slate-600">
          A bill can&apos;t be saved until somebody signs in. Go to <b>Settings → Who is billing</b> in
          the sidebar, pick your name and enter your password.
        </p>
        <p className="rounded-xl bg-slate-50 px-3 py-2 text-[12.5px] text-slate-500">
          Your items, customer details and payment stay exactly as they are — nothing on this bill is lost.
        </p>
      </div>
    </Modal>
  );
}
