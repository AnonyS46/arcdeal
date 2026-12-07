"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type { ChequeScene, SceneState, SceneText } from "./chequeScene";

export type StageMode = "loading" | "live" | "static";

const START: SceneState = { m1: "held", m2: "held", m3: "held" };

/**
 * Runs the 3D cheque on `canvas` and reports what its stubs are showing.
 * `mode` stays "loading" for visitors who ask for reduced motion (three.js is never fetched
 * for them) and turns "static" when WebGL is missing or its context is lost; in both cases
 * the caller shows the flat specimen cheque instead.
 * `text` is every word painted on the cheque; when it changes (the page language), the live
 * scene repaints its paper without being rebuilt.
 */
export function useChequeScene(
  canvas: RefObject<HTMLCanvasElement | null>,
  getProgress: () => number,
  getCut: () => number,
  text: SceneText,
) {
  const [mode, setMode] = useState<StageMode>("loading");
  const [state, setState] = useState<SceneState>(START);
  const sceneRef = useRef<ChequeScene | undefined>(undefined);
  const textRef = useRef(text);

  useEffect(() => {
    textRef.current = text;
    sceneRef.current?.setText(text);
  }, [text]);

  useEffect(() => {
    const el = canvas.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let cancelled = false;
    let scene: ChequeScene | undefined;
    const undo: (() => void)[] = [];

    (async () => {
      try {
        const css = getComputedStyle(el);
        const sans = css.getPropertyValue("--font-franklin").trim() || "sans-serif";
        const mono = css.getPropertyValue("--font-figures").trim() || "monospace";
        // three.js is fetched here, after the page has painted, and only when it will be used.
        // The sample text also pulls in any Vietnamese font subset, so a later switch to
        // Vietnamese paints with the real face instead of a fallback.
        const sample = "Aa 0 ăâđêôơư ếộữ";
        const [mod] = await Promise.all([
          import("./chequeScene"),
          ...[`400 12px ${sans}`, `600 12px ${sans}`, `700 12px ${sans}`, `400 12px ${mono}`, `700 12px ${mono}`].map((f) =>
            document.fonts.load(f, sample).catch(() => undefined),
          ),
        ]);
        if (cancelled) return;
        scene = mod.createChequeScene(el, { sans, mono }, getProgress, setState, textRef.current, getCut);
        sceneRef.current = scene;
      } catch {
        if (!cancelled) setMode("static");
        return;
      }

      const live = scene;
      const fit = () => live.setSize(el.clientWidth, el.clientHeight);
      const resize = new ResizeObserver(fit);
      resize.observe(el);
      const seen = new IntersectionObserver(([entry]) => live.setRunning(entry.isIntersecting));
      seen.observe(el);
      const onMove = (e: PointerEvent) => {
        if (e.pointerType !== "mouse") return;
        const r = el.getBoundingClientRect();
        const x = (e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2);
        const y = (e.clientY - (r.top + r.height / 2)) / (window.innerHeight / 2);
        live.setPointer(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y)));
      };
      const onLost = (e: Event) => {
        e.preventDefault();
        live.dispose();
        sceneRef.current = undefined;
        setMode("static");
      };
      window.addEventListener("pointermove", onMove, { passive: true });
      el.addEventListener("webglcontextlost", onLost);
      undo.push(
        () => resize.disconnect(),
        () => seen.disconnect(),
        () => window.removeEventListener("pointermove", onMove),
        () => el.removeEventListener("webglcontextlost", onLost),
      );
      fit();
      setMode("live");
    })();

    return () => {
      cancelled = true;
      for (const fn of undo) fn();
      scene?.dispose();
      sceneRef.current = undefined;
    };
  }, [canvas, getProgress, getCut]);

  return { mode, state };
}
