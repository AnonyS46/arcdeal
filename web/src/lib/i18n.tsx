"use client";

import { createContext, useCallback, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";

export const LANGS = ["en", "vi"] as const;
export type Lang = (typeof LANGS)[number];

const KEY = "arcdeal.lang";
const listeners = new Set<() => void>();

function read(): Lang {
  const saved = window.localStorage.getItem(KEY);
  if (saved === "en" || saved === "vi") return saved;
  // First visit: follow the browser.
  return navigator.language.toLowerCase().startsWith("vi") ? "vi" : "en";
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => e.key === KEY && fn();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}

const LangContext = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: "en", setLang: () => {} });

/**
 * The page language. The server always renders English (it cannot see the visitor's choice);
 * the saved choice takes over right after hydration, without a hydration mismatch.
 */
export function LangProvider({ children }: { children: ReactNode }) {
  const lang = useSyncExternalStore(subscribe, read, () => "en" as Lang);
  const setLang = useCallback((l: Lang) => {
    window.localStorage.setItem(KEY, l);
    listeners.forEach((fn) => fn());
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return <LangContext.Provider value={{ lang, setLang }}>{children}</LangContext.Provider>;
}

export function useLang() {
  return useContext(LangContext);
}

/**
 * Pick this component's copy for the current language. Each component keeps its own
 * `{ en, vi }` object next to its markup; `vi` must have the same shape as `en`.
 */
export function useCopy<T>(copy: { en: T; vi: NoInfer<T> }): T {
  return copy[useLang().lang];
}
