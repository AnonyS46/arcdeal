"use client";

import { useEffect, useRef, useState } from "react";
import { parseUnits } from "viem";
import { ChequeFace, TrustBar, TrustLegend, type Segment } from "@/components/Cheque";
import type { ChequeScene, SceneState } from "./chequeScene";

const u = (n: string) => parseUnits(n, 6);
const TOTAL = u("1200");
const START: SceneState = { m1: "held", m2: "held", m3: "held" };

function segmentsOf(s: SceneState): Segment[] {
  const third: Segment[] =
    s.m3 === "split"
      ? [
          { key: "3a", amount: u("180"), state: "settled" },
          { key: "3b", amount: u("120"), state: "returned" },
        ]
      : [{ key: "3a", amount: u("300"), state: s.m3 }];
  return [{ key: "1", amount: u("400"), state: s.m1 }, { key: "2", amount: u("500"), state: s.m2 }, ...third];
}

const specimen = (
  <ChequeFace
    specimen
    id={42}
    title="Brand identity, 3 milestones"
    status={<span className="text-xs font-semibold text-green-deep">Held in trust</span>}
    payee={<span>Sample freelancer</span>}
    payer={<span>Sample client</span>}
    total={TOTAL}
    segments={[
      { key: "1", amount: u("400"), state: "cleared" },
      { key: "2", amount: u("500"), state: "review" },
      { key: "3", amount: u("300"), state: "held" },
    ]}
    footer={<p className="text-xs text-ink-3">Example only. Connect a wallet to see your real deals.</p>}
  />
);

const STICKY_TOP = "lg:top-[calc(var(--hdr,3.75rem)+1.5rem)]";

/**
 * The sample cheque beside the "How a deal works" steps.
 * With WebGL it is a 3D sheet whose stubs tear off as `getProgress` (0..4) advances.
 * With reduced motion, or without WebGL, it is the flat specimen cheque instead.
 */
export function ChequeStage({ getProgress, className = "" }: { getProgress: () => number; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<"loading" | "live" | "static">("loading");
  const [state, setState] = useState<SceneState>(START);

  useEffect(() => {
    const el = canvas.current;
    const host = root.current;
    if (!el || !host || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let cancelled = false;
    let scene: ChequeScene | undefined;
    const undo: (() => void)[] = [];

    (async () => {
      try {
        const css = getComputedStyle(host);
        const sans = css.getPropertyValue("--font-franklin").trim() || "sans-serif";
        const mono = css.getPropertyValue("--font-figures").trim() || "monospace";
        // three.js is fetched here, after the page has painted, and only when it will be used.
        const [mod] = await Promise.all([
          import("./chequeScene"),
          ...[`400 12px ${sans}`, `600 12px ${sans}`, `700 12px ${sans}`, `400 12px ${mono}`, `700 12px ${mono}`].map((f) =>
            document.fonts.load(f).catch(() => undefined),
          ),
        ]);
        if (cancelled) return;
        scene = mod.createChequeScene(el, { sans, mono }, getProgress, setState);
      } catch {
        if (!cancelled) setMode("static");
        return;
      }

      const live = scene;
      const box = el.parentElement ?? host;
      const resize = new ResizeObserver(() => live.setSize(box.clientWidth, box.clientHeight));
      resize.observe(box);
      const seen = new IntersectionObserver(([entry]) => live.setRunning(entry.isIntersecting));
      seen.observe(box);
      const onMove = (e: PointerEvent) => {
        if (e.pointerType !== "mouse") return;
        const r = box.getBoundingClientRect();
        const x = (e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2);
        const y = (e.clientY - (r.top + r.height / 2)) / (window.innerHeight / 2);
        live.setPointer(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y)));
      };
      const onLost = (e: Event) => {
        e.preventDefault();
        live.dispose();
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
      live.setSize(box.clientWidth, box.clientHeight);
      setMode("live");
    })();

    return () => {
      cancelled = true;
      for (const fn of undo) fn();
      scene?.dispose();
    };
  }, [getProgress]);

  if (mode === "static") {
    return <div className={`${className} lg:sticky ${STICKY_TOP}`}>{specimen}</div>;
  }

  return (
    <div
      ref={root}
      className={`${className} sticky top-[var(--hdr,3.75rem)] z-10 -mx-4 flex h-[clamp(270px,44svh,360px)] flex-col border-b border-rule bg-paper px-4 pb-3 lg:mx-0 lg:h-[min(620px,calc(100svh-var(--hdr,3.75rem)-3rem))] lg:border-0 lg:bg-transparent lg:px-0 lg:pb-0 ${STICKY_TOP} motion-reduce:static! motion-reduce:mx-0! motion-reduce:h-auto! motion-reduce:border-0! motion-reduce:px-0! motion-reduce:pb-0! lg:motion-reduce:sticky!`}
    >
      <div className="relative min-h-0 flex-1 motion-reduce:hidden">
        <canvas
          ref={canvas}
          aria-hidden
          className={`absolute inset-0 h-full w-full transition-opacity duration-700 ease-out ${mode === "live" ? "opacity-100" : "opacity-0"}`}
        />
      </div>
      <div className={`min-h-[3.25rem] space-y-2 transition-opacity duration-700 sm:min-h-0 motion-reduce:hidden ${mode === "live" ? "opacity-100" : "opacity-0"}`}>
        <TrustBar segments={segmentsOf(state)} total={TOTAL} size="sm" />
        <TrustLegend segments={segmentsOf(state)} />
      </div>
      <p className="sr-only">
        Illustration: a sample deal of 1,200.00 USDC with three milestones. As you read the steps, each milestone is
        paid out to the freelancer, and the last one is split by the arbiter.
      </p>
      <div className="hidden motion-reduce:block">{specimen}</div>
    </div>
  );
}
