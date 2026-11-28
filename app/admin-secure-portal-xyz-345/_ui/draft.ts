"use client";

// A bill that is half-built must survive the counter walking away from it.
//
// The billing panels are routes, so going to Orders, Inventory or anywhere else
// unmounts them — and plain useState would throw away every item, the
// customer's name and number, the discount and the payment. That is exactly
// what happened when nobody was signed in as the biller: they went to sign in,
// came back, and had to key the whole bill in again.
//
// useDraft() is useState that remembers. Each field is kept:
//   * in memory, for the rest of this visit — coming back to the page gives
//     the same values straight away, on the first render;
//   * in sessionStorage, so even a reload of this tab keeps the bill. That copy
//     is only read AFTER the first render, so the server-rendered HTML and the
//     first client render always agree (no hydration mismatch).
//
// Saving a bill resets every field through the same setters, so the draft is
// cleared by exactly the code that already cleared the screen.

import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from "react";

const PREFIX = "adm-draft:";
const mem = new Map<string, unknown>();

function readStored(k: string): { ok: true; v: unknown } | { ok: false } {
  try {
    const raw = sessionStorage.getItem(PREFIX + k);
    return raw == null ? { ok: false } : { ok: true, v: JSON.parse(raw) };
  } catch {
    return { ok: false };
  }
}

function writeStored(k: string, v: unknown) {
  try {
    sessionStorage.setItem(PREFIX + k, JSON.stringify(v));
  } catch {
    /* storage full or off — the in-memory copy still covers navigation */
  }
}

/** useState that survives the page being left and come back to.
 *  `ns` names the draft (one per billing panel), `field` the value in it. */
export function useDraft<T>(ns: string, field: string, initial: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  const k = `${ns}.${field}`;
  const [v, setV] = useState<T>(() =>
    mem.has(k) ? (mem.get(k) as T) : typeof initial === "function" ? (initial as () => T)() : initial,
  );

  // After a reload the memory is empty; pick the bill back up from this tab's
  // storage. Runs once, after the first paint.
  useEffect(() => {
    if (mem.has(k)) return;
    const got = readStored(k);
    if (!got.ok) return;
    mem.set(k, got.v);
    // Restoring from an external store (sessionStorage) once, after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setV(got.v as T);
  }, [k]);

  const set = useCallback<Dispatch<SetStateAction<T>>>(
    (next) => {
      setV((cur) => {
        const val = typeof next === "function" ? (next as (p: T) => T)(cur) : next;
        mem.set(k, val);
        writeStored(k, val);
        return val;
      });
    },
    [k],
  );

  return [v, set];
}
