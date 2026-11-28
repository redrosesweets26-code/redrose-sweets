"use client";

// Shop switches, live on every screen.
//
// One `app_settings` row (id = 'ops', value jsonb) holds them, so the admin
// panel, the customer menu and the landing page all read the same answer and
// all three change the moment the owner flips the switch — no reload, because
// `app_settings` is already on Realtime.
//
// The switches are the three ways a customer can order from the website:
// dine-in, takeaway and delivery, each on or off on its own. Whatever is off
// simply is not offered at checkout; with all three off the menu is browse-only
// (every item, every photo, every price) and nothing can be ordered. They never
// touch the waiter, the chef or the counter.
//
// The browser's copy decides what the UI SHOWS. What it is allowed to DO is
// decided on the server from the same row — see app/lib/server/ops.ts.

import { createRealtimeStore } from './createRealtimeStore';
import { write } from './dbWrite';
import { getSupabaseData } from './supabase';

export const OPS_ROW_ID = 'ops';

export interface Ops {
  dineIn: boolean;
  takeaway: boolean;
  delivery: boolean;
  /** Any of the three is on. Derived — never set on its own. */
  orderingEnabled: boolean;
}

export type OpsSwitch = 'dineIn' | 'takeaway' | 'delivery';

export const DEFAULT_OPS: Ops = { dineIn: true, takeaway: true, delivery: true, orderingEnabled: true };

interface Row extends Ops { id: string }

/** Same reading as the server's opsFromValue(): a row saved before the three
 *  switches existed only has `orderingEnabled`, and each missing switch takes
 *  that value — so a website that was closed stays closed. */
function opsOf(raw: unknown): Ops {
  const v = (raw ?? {}) as Record<string, unknown>;
  const legacy = v.orderingEnabled !== false;
  const pick = (k: string) => (typeof v[k] === 'boolean' ? (v[k] as boolean) : legacy);
  const dineIn = pick('dineIn');
  const takeaway = pick('takeaway');
  const delivery = pick('delivery');
  return { dineIn, takeaway, delivery, orderingEnabled: dineIn || takeaway || delivery };
}

function fromRow(r: Record<string, unknown>): Row {
  return { id: String(r.id), ...opsOf(r.value) };
}

const store = createRealtimeStore<Row>({ table: 'app_settings', fromRow });

export function subscribeToOps(cb: () => void): () => void {
  store.ensureHydrated();
  return store.subscribe(cb);
}
export function getOpsSnapshot(): Row[] {
  return store.getSnapshot();
}
export function getOpsServerSnapshot(): Row[] {
  return store.getServerSnapshot();
}

/* The backstop pull. Realtime pushes switch changes to open pages; this asks
   the database directly, for the ONE row we care about (not the whole
   app_settings table), when the push might have been missed — the customer
   coming back to the tab, opening checkout, or placing an order.
   Background pulls are throttled to one per 15 s (focus and "tab visible"
   fire together, and phones fire them a lot). The pull right before an order
   is placed passes force, so it always asks. */
const PULL_EVERY_MS = 15_000;
let lastPull = 0;
let inflight: Promise<Ops> | null = null;

/** Ask the database for the switches now, instead of waiting for Realtime.
 *  Resolves with the fresh switches (or the cached ones if offline). */
export function refreshOps(opts: { force?: boolean } = {}): Promise<Ops> {
  if (!opts.force && Date.now() - lastPull < PULL_EVERY_MS) return Promise.resolve(opsFrom(store.get()));
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const sb = getSupabaseData();
      if (!sb) return opsFrom(store.get());
      const { data, error } = await sb.from('app_settings').select('id,value').eq('id', OPS_ROW_ID).maybeSingle();
      if (!error) {
        lastPull = Date.now();
        if (data) {
          const row = fromRow(data as Record<string, unknown>);
          store.patchLocal((cur) =>
            cur.some((r) => r.id === OPS_ROW_ID) ? cur.map((r) => (r.id === OPS_ROW_ID ? row : r)) : [row, ...cur],
          );
        }
      }
    } catch {
      /* offline — the cached switches stand, and the server still decides */
    }
    return opsFrom(store.get());
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}

/** The switches out of the store's rows. */
export function opsFrom(rows: Row[]): Ops {
  const row = rows.find((r) => r.id === OPS_ROW_ID);
  if (!row) return DEFAULT_OPS;
  const { dineIn, takeaway, delivery } = row;
  return { dineIn, takeaway, delivery, orderingEnabled: dineIn || takeaway || delivery };
}

function hint(message: string | undefined): string {
  return /schema cache|does not exist|unknown table/i.test(message || '')
    ? 'This needs supabase/app_settings.sql — run it in the Supabase SQL editor.'
    : message || 'Could not save that.';
}

/** Save the switches. Creates the row the first time it is used.
 *
 *  app_settings.sql only seeds the tax row, so on a shop that has never
 *  touched this switch there is nothing to UPDATE — and an update that matches
 *  no row comes back from PostgREST as a success, not an error. So which way
 *  round we go is decided by what the store has, not by a failed update. */
export async function saveOps(next: Ops): Promise<{ ok: boolean; error?: string }> {
  const existed = store.get().some((r) => r.id === OPS_ROW_ID);
  const clean = opsOf({ dineIn: next.dineIn, takeaway: next.takeaway, delivery: next.delivery });
  const row: Row = { id: OPS_ROW_ID, ...clean };
  store.patchLocal((cur) =>
    existed ? cur.map((r) => (r.id === OPS_ROW_ID ? row : r)) : [row, ...cur],
  );
  // orderingEnabled is written too, so anything still reading only that key
  // (an older tab left open) agrees with the three switches.
  const value = { dineIn: clean.dineIn, takeaway: clean.takeaway, delivery: clean.delivery, orderingEnabled: clean.orderingEnabled };

  if (existed) {
    const { error } = await write({ table: 'app_settings', op: 'update', values: { value }, match: { id: OPS_ROW_ID } });
    if (error) { void store.refetch(); return { ok: false, error: hint(error.message) }; }
    return { ok: true };
  }

  const ins = await write({ table: 'app_settings', op: 'insert', values: { id: OPS_ROW_ID, value } });
  if (!ins.error) return { ok: true };
  // Another device created the row between our read and this insert — the
  // switch is still what the owner asked for, so write it as an update.
  const up = await write({ table: 'app_settings', op: 'update', values: { value }, match: { id: OPS_ROW_ID } });
  if (up.error) { void store.refetch(); return { ok: false, error: hint(ins.error.message) }; }
  return { ok: true };
}
