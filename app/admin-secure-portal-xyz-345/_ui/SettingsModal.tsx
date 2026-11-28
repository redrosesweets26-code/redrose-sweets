"use client";

// Settings — opened from the sidebar (and from the billing panels when nobody
// is signed in as the biller). Two things live here:
//
//   1. Who is billing. The counter staff sign in with their own password and
//      sign off when they leave. Both billing panels (the shop's POS and
//      wholesale) follow it: nobody signed in → nothing can be billed.
//
//   2. Website orders. Dine-in, takeaway and delivery, each on or off on its
//      own. One that is off is greyed out at the customer's checkout and the
//      server refuses it; with all three off the website is browse-only. These
//      switches only govern the customer menu — the waiter station, the chef
//      station and the counter are never affected.
//
// It is a dialog, not a page, so opening it never throws away a bill that is
// half-built on the billing screen underneath.

import { useState } from "react";
import { useAdmin } from "./Store";
import BillerSettings from "./BillerCard";
import { Icon, Modal, Switch, cx, type IconName } from "./kit";
import type { OpsSwitch } from "../../lib/opsStore";

const MODES: { key: OpsSwitch; label: string; icon: IconName; on: string; off: string }[] = [
  { key: "dineIn", label: "Dine-in", icon: "tables", on: "Guests at a table can order from their phone.", off: "Guests can't send a dine-in order from the website." },
  { key: "takeaway", label: "Takeaway", icon: "bag", on: "Customers can order ahead and pick up.", off: "Customers can't send a takeaway order from the website." },
  { key: "delivery", label: "Delivery", icon: "cart", on: "Customers can order to their address.", off: "Customers can't send a delivery order from the website." },
];

export function OnlineStatusBadge({ className }: { className?: string }) {
  const { ops } = useAdmin();
  const on = ops.orderingEnabled;
  const open = MODES.filter((m) => ops[m.key]).map((m) => m.label);
  return (
    <span
      className={cx(
        "inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wide",
        on ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500",
        className,
      )}
      title={
        on
          ? `Customers can order from the website: ${open.join(", ")}. Change it in Settings.`
          : "The website is browse-only. Change it in Settings."
      }
    >
      <span className={cx("h-2 w-2 rounded-full", on ? "adm-pulse bg-emerald-500" : "bg-slate-400")} />
      {on ? "Website live" : "Website inactive"}
    </span>
  );
}

function Section({ title, icon, children }: { title: string; icon: IconName; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">
        <Icon name={icon} size={14} /> {title}
      </h3>
      {children}
    </section>
  );
}

export default function SettingsModal() {
  const { ops, setOps, toast, settingsOpen, closeSettings } = useAdmin();
  const [busy, setBusy] = useState<OpsSwitch | null>(null);
  const anyOn = ops.orderingEnabled;

  const flip = async (key: OpsSwitch, next: boolean) => {
    if (busy) return;
    setBusy(key);
    const r = await setOps({ ...ops, [key]: next });
    setBusy(null);
    const label = MODES.find((m) => m.key === key)?.label ?? key;
    if (!r.ok) return toast({ kind: "err", title: "Could not change that", body: r.error });
    toast({
      kind: "ok",
      title: `${label} is ${next ? "ON" : "OFF"} on the website`,
      body: next
        ? `Customers can choose ${label.toLowerCase()} at checkout again.`
        : `${label} is greyed out at checkout. The waiter, chef and counter are not affected.`,
    });
  };

  return (
    <Modal open={settingsOpen} onClose={closeSettings} title="Settings">
      <div className="space-y-6">
        <Section title="Who is billing" icon="users">
          <BillerSettings />
        </Section>

        <Section title="Website orders" icon="globe">
          <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200">
            {MODES.map((m) => {
              const on = ops[m.key];
              return (
                <div key={m.key} className={cx("flex items-center gap-3 px-4 py-3", !on && "bg-slate-50/80")}>
                  <span
                    className={cx(
                      "grid h-9 w-9 shrink-0 place-items-center rounded-xl",
                      on ? "bg-emerald-500 text-white" : "bg-slate-200 text-slate-500",
                    )}
                  >
                    <Icon name={m.icon} size={17} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <b className={cx("block text-[14px]", on ? "text-slate-900" : "text-slate-500")}>{m.label}</b>
                    <span className="block text-[12px] text-slate-500">{on ? m.on : m.off}</span>
                  </span>
                  <span className={cx("w-7 text-right text-[10.5px] font-bold uppercase tracking-[0.12em]", on ? "text-emerald-700" : "text-slate-400")}>
                    {busy === m.key ? "…" : on ? "On" : "Off"}
                  </span>
                  <Switch on={on} onChange={(v) => void flip(m.key, v)} label={`${m.label} orders from the website`} />
                </div>
              );
            })}
          </div>
          {!anyOn && (
            <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">
              <b>All three are off</b> — the website is browse-only. Customers can see the menu and the prices, but
              nothing can be ordered.
            </p>
          )}
          <p className="text-[12px] leading-relaxed text-slate-500">
            These only change what customers can choose on the website menu. Billing, open tabs, the waiter
            station and the chef station all carry on as normal.
          </p>
        </Section>
      </div>
    </Modal>
  );
}
