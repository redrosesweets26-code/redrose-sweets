import type { SupabaseClient } from '@supabase/supabase-js';

// Shop switches the owner flips from the panel, read on the SERVER.
//
// They live in one `app_settings` row (id = 'ops'); the browser reads the same
// row through app/lib/opsStore.ts. The switches are the three ways a customer
// can order from the website — dine-in, takeaway and delivery — each on or off
// on its own. With all three off, the website is a menu people can look at and
// nothing more.
//
// They only govern CUSTOMER orders. The waiter, the chef and the counter carry
// on exactly as before whatever is switched off.
//
// Hiding the buttons in the browser is a courtesy; THIS is the rule. Anyone can
// post to /api/db by hand, so the answer to "may a customer place this order?"
// has to be settled here, from the database, on every insert.

export const OPS_ROW_ID = 'ops';

export interface Ops {
  dineIn: boolean;
  takeaway: boolean;
  delivery: boolean;
  /** Any of the three is on. Derived — never stored on its own. */
  orderingEnabled: boolean;
}

export const DEFAULT_OPS: Ops = { dineIn: true, takeaway: true, delivery: true, orderingEnabled: true };

/** Read the switches out of the stored jsonb.
 *  A row written before the three switches existed only has `orderingEnabled`;
 *  each missing switch takes that value, so a shop that had closed the website
 *  stays closed and one that was open stays open. */
export function opsFromValue(raw: unknown): Ops {
  const v = (raw ?? {}) as Record<string, unknown>;
  const legacy = v.orderingEnabled !== false;
  const pick = (k: string) => (typeof v[k] === 'boolean' ? (v[k] as boolean) : legacy);
  const dineIn = pick('dineIn');
  const takeaway = pick('takeaway');
  const delivery = pick('delivery');
  return { dineIn, takeaway, delivery, orderingEnabled: dineIn || takeaway || delivery };
}

/** The shop's switches. Falls back to the defaults (all ON) when the row is
 *  missing or unreadable, so a database hiccup never closes the shop. */
export async function loadOps(sb: SupabaseClient): Promise<Ops> {
  const { data, error } = await sb
    .from('app_settings')
    .select('value')
    .eq('id', OPS_ROW_ID)
    .maybeSingle();
  if (error || !data) return DEFAULT_OPS;
  return opsFromValue(data.value);
}

/** May a customer place an order of this mode from the website right now?
 *  'standing' is somebody eating in at the shop, so it follows dine-in. */
export function modeOpen(ops: Ops, mode: string): boolean {
  if (mode === 'takeaway') return ops.takeaway;
  if (mode === 'delivery') return ops.delivery;
  return ops.dineIn;
}

export const MODE_CLOSED_MESSAGE: Record<string, string> = {
  table: 'Dine-in orders are not being taken from the website right now.',
  standing: 'Dine-in orders are not being taken from the website right now.',
  takeaway: 'Takeaway orders are not being taken from the website right now.',
  delivery: 'Delivery orders are not being taken from the website right now.',
};
