"use client";

import { useSyncExternalStore } from "react";

const KEY = "ventori_compact_tables";
const SYNC_EVENT = "ventori_compact_tables_sync";

export function getCompactTablesFromStorage(): boolean {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(KEY) === "true";
  } catch {
    return false;
  }
}

export function setCompactTablesInStorage(value: boolean): void {
  try {
    if (value) {
      window.localStorage.setItem(KEY, "true");
    } else {
      window.localStorage.removeItem(KEY);
    }
    window.dispatchEvent(new Event(SYNC_EVENT));
  } catch {
    /* ignore */
  }
}

function subscribe(listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) listener();
  };
  const onCustom = () => listener();
  window.addEventListener("storage", onStorage);
  window.addEventListener(SYNC_EVENT, onCustom);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(SYNC_EVENT, onCustom);
  };
}

export function useCompactTables(): boolean {
  return useSyncExternalStore(subscribe, getCompactTablesFromStorage, () => false);
}
