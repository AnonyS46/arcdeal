"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { parseUnits } from "viem";
import { ChequeFace, TrustBar, TrustLegend, type Segment } from "@/components/Cheque";
import { useCopy } from "@/lib/i18n";
import type { SceneState, SceneText } from "./chequeScene";
import { useChequeScene } from "./useChequeScene";

const EN_SCENE: SceneText = {
  lang: "en",
  lead: "ArcDeal · Deal ",
  no: "No.",
  held: "Held in trust",
  completed: "Completed",
  title: "Build on Arc, grow the community",
  payTo: "Pay to the order of",
  open: "Open to proposals",
  payee: "Lecter Vu",
  from: "From",
  payer: "Arc / Circle team",
  footer: "Example deal. The budget is held by a public contract on Arc.",
  stubs: ["Ship the dApp", "Host meetups", "Run workshops"],
  looks: { held: "Held in trust", review: "In review", cleared: "Paid out", disputed: "In dispute", settled: "Settled", returned: "Returned" },
  paid: "Paid to freelancer",
  back: "Back to client",
};

const VI_SCENE: SceneText = {
  lang: "vi",
  lead: "ArcDeal · Deal ",
  no: "Số",
  held: "Đang ký quỹ",
  completed: "Hoàn tất",
  title: "Xây trên Arc, phát triển cộng đồng",
  payTo: "Trả cho",
  open: "Đang nhận đề xuất",
  payee: "Lecter Vu",
  from: "Từ",
  payer: "Đội Arc / Circle",
  footer: "Deal mẫu. Ngân sách do một hợp đồng công khai trên Arc giữ.",
  stubs: ["Ra mắt dApp", "Tổ chức meetup", "Mở workshop"],
  looks: { held: "Đang ký quỹ", review: "Đang duyệt", cleared: "Đã trả", disputed: "Tranh chấp", settled: "Đã phân xử", returned: "Đã hoàn" },
  paid: "Đã trả freelancer",
  back: "Trả lại khách hàng",
};

const COPY = {
  en: {
    steps: [
      ["The client funds the deal", "The whole budget, in USDC or EURC, is locked before any work starts. Name a freelancer you already know, or post it as an open job."],
      ["Freelancers apply, the client hires", "On an open job, freelancers send a short proposal letter. The client reads them and hires one. Only that freelancer can deliver."],
      ["The freelancer delivers", "Each milestone is submitted with a link to the work. The deal sets a delivery deadline: if a milestone is late, the client can take its money back."],
      ["The milestone is paid", "When the client approves, that milestone is paid out in under a second. If the client does not answer within the review period, the freelancer can claim it."],
      ["Disagreements are split fairly", "Either side can open a dispute. A neutral arbiter decides what share goes to each side. With no decision in 14 days, either side can split the milestone evenly."],
    ] as [string, string][],
    howItWorks: "How a deal works",
    illustration:
      "Illustration: a sample deal of 1,200.00 USDC with three milestones. As you read the steps, each milestone is paid out to the freelancer, and the last one is split by the arbiter.",
    jumpTo: "Jump to a step",
    step: (n: number, title: string) => `Step ${n}: ${title}`,
    specimenStatus: "Held in trust",
    specimenFooter: "Example only. Connect a wallet to see your real deals.",
    scene: EN_SCENE,
  },
  vi: {
    steps: [
      ["Khách hàng nạp tiền vào deal", "Toàn bộ ngân sách, bằng USDC hoặc EURC, được khoá trước khi bắt đầu làm. Chọn một freelancer bạn đã biết, hoặc đăng thành job mở."],
      ["Freelancer ứng tuyển, khách hàng chọn người", "Với job mở, freelancer gửi một thư đề xuất ngắn. Khách hàng đọc và thuê một người. Chỉ freelancer đó được giao bài."],
      ["Freelancer giao bài", "Mỗi mốc được nộp kèm link sản phẩm. Deal có hạn giao: nếu một mốc trễ hạn, khách hàng có thể lấy lại tiền của mốc đó."],
      ["Mốc được trả tiền", "Khách hàng duyệt là mốc đó được trả trong chưa đầy một giây. Nếu khách hàng không phản hồi trong thời gian duyệt, freelancer có thể tự nhận tiền."],
      ["Bất đồng được chia công bằng", "Bên nào cũng có thể mở tranh chấp. Một trọng tài trung lập quyết định mỗi bên nhận bao nhiêu. Sau 14 ngày chưa có quyết định, bên nào cũng có thể chia đôi mốc đó."],
    ] as [string, string][],
    howItWorks: "Một deal diễn ra thế nào",
    illustration:
      "Minh hoạ: một deal mẫu 1,200.00 USDC với ba mốc. Khi bạn đọc qua từng bước, mỗi mốc được trả cho freelancer, và mốc cuối được trọng tài chia.",
    jumpTo: "Chuyển đến một bước",
    step: (n: number, title: string) => `Bước ${n}: ${title}`,
    specimenStatus: "Đang ký quỹ",
    specimenFooter: "Chỉ là ví dụ. Kết nối ví để xem các deal thật của bạn.",
    scene: VI_SCENE,
  },
};
const LAST = COPY.en.steps.length - 1;

// The film's scroll, in viewport heights: a short hold on the first frame, 55 per step change,
// and a hold on the last frame before the page moves on. 12 + 4 x 55 + 30 = 262, which is the
// track's height beyond the pinned stage (see the 362svh below).
const LEAD = 0.12;
const TAIL = 0.3;

const u = (n: string) => parseUnits(n, 6);
const TOTAL = u("1200");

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

function Specimen() {
  const t = useCopy(COPY);
  return (
    <ChequeFace
      specimen
      id={42}
      title={t.scene.title}
      status={<span className="text-xs font-semibold text-green-deep">{t.specimenStatus}</span>}
      payee={<span>{t.scene.payee}</span>}
      payer={<span>{t.scene.payer}</span>}
      total={TOTAL}
      segments={[
        { key: "1", amount: u("400"), state: "cleared" },
        { key: "2", amount: u("500"), state: "review" },
        { key: "3", amount: u("300"), state: "held" },
      ]}
      footer={<p className="text-xs text-ink-3">{t.specimenFooter}</p>}
    />
  );
}

/**
 * "How a deal works", told by one cheque.
 * The stage pins under the site header and the page's scroll plays the deal: the payee is inked
 * in, stubs lift and tear off as milestones are paid, the last one is split by the arbiter.
 * One caption at a time sits under the cheque, so the cheque stays the subject.
 * With reduced motion, a very short window, or no WebGL, it is the flat specimen and a plain list.
 */
export function DealFilm({ className = "" }: { className?: string }) {
  const root = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const hdr = useRef(60);
  const [active, setActive] = useState(0);
  const t = useCopy(COPY);
  const STEPS = t.steps;

  /** Where the track is, and how much scroll the film itself gets, in px. */
  const measure = useCallback(() => {
    const el = track.current;
    const stage = pin.current;
    if (!el || !stage) return null;
    const lead = LEAD * window.innerHeight;
    const run = el.offsetHeight - stage.offsetHeight - lead - TAIL * window.innerHeight;
    return run > 0 ? { top: el.getBoundingClientRect().top, lead, run } : null;
  }, []);

  /** Position in the film: 0 is step one, 4 is step five. */
  const getProgress = useCallback(() => {
    const m = measure();
    if (!m) return 0;
    return Math.min(1, Math.max(0, (hdr.current - m.top - m.lead) / m.run)) * LAST;
  }, [measure]);

  /** How much of the stage is still below the fold, before it pins. */
  const getCut = useCallback(() => {
    const el = canvas.current;
    return el ? el.getBoundingClientRect().bottom - window.innerHeight : 0;
  }, []);

  const { mode, state } = useChequeScene(canvas, getProgress, getCut, t.scene);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      setActive(Math.round(getProgress()));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);

    // The stage pins just under the site header, whose height changes with the demo bar.
    const header = document.querySelector("header");
    const fit = () => {
      hdr.current = header?.offsetHeight ?? 60;
      root.current?.style.setProperty("--hdr", `${hdr.current}px`);
      onScroll();
    };
    const watch = new ResizeObserver(fit);
    if (header) watch.observe(header);
    fit();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      watch.disconnect();
    };
  }, [getProgress]);

  const jump = (i: number) => {
    const m = measure();
    if (!m) return;
    window.scrollTo({ top: Math.round(window.scrollY + m.top - hdr.current + m.lead + (i / LAST) * m.run), behavior: "smooth" });
  };

  const segments = segmentsOf(state);

  return (
    <section ref={root} aria-label={t.howItWorks} className={className}>
      {mode !== "static" && (
        <div ref={track} className="h-[calc(362svh-var(--hdr,3.75rem))] motion-reduce:hidden [@media(max-height:480px)]:hidden">
          <h2 className="sr-only">{t.howItWorks}</h2>
          <div ref={pin} className="sticky top-[var(--hdr,3.75rem)] flex h-[calc(100svh-var(--hdr,3.75rem))] flex-col pb-4 sm:pb-5">
            <div className="relative min-h-0 flex-1">
              <canvas
                ref={canvas}
                aria-hidden
                className={`pointer-events-none absolute inset-y-0 -left-4 h-full w-[calc(100%+2rem)] transition-opacity duration-700 ease-out ${mode === "live" ? "opacity-100" : "opacity-0"}`}
              />
            </div>
            <p className="sr-only">{t.illustration}</p>

            <div className="grid gap-x-12 border-t border-rule-strong pt-2 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_1fr] lg:pt-4">
              <div role="group" aria-label={t.jumpTo} className="-ml-2 flex lg:col-start-2 lg:row-start-1 lg:-mt-2">
                {STEPS.map(([title], i) => (
                  <button
                    key={title}
                    type="button"
                    onClick={() => jump(i)}
                    aria-current={i === active ? "step" : undefined}
                    aria-label={t.step(i + 1, title)}
                    className="group grid h-11 w-11 place-items-center"
                  >
                    <span
                      className={`figures grid h-7 w-7 place-items-center rounded-sm border text-sm font-bold transition-colors duration-300 ease-out ${
                        i === active
                          ? "border-green bg-green text-sheet"
                          : i < active
                            ? "border-green/45 bg-tint text-green-deep group-hover:border-green"
                            : "border-rule-strong bg-sheet text-ink-2 group-hover:border-ink-3"
                      }`}
                    >
                      {i + 1}
                    </span>
                  </button>
                ))}
              </div>

              <ol className="grid lg:col-start-1 lg:row-span-2 lg:row-start-1">
                {STEPS.map(([title, body], i) => (
                  <li
                    key={title}
                    className={`[grid-area:1/1] transition-[opacity,translate] duration-300 ease-out ${
                      i === active ? "" : `pointer-events-none opacity-0 ${i < active ? "-translate-y-2" : "translate-y-2"}`
                    }`}
                  >
                    <h3 className="text-xl leading-snug font-semibold sm:text-2xl">{title}</h3>
                    <p className="mt-1 max-w-[62ch] leading-relaxed text-ink-2 sm:mt-1.5">{body}</p>
                  </li>
                ))}
              </ol>

              <div className="mt-3 h-14 space-y-2 lg:col-start-2 lg:row-start-2 lg:mt-1">
                <TrustBar segments={segments} total={TOTAL} size="sm" />
                <TrustLegend segments={segments} />
              </div>
            </div>
          </div>
        </div>
      )}

      <div className={`pt-6 lg:pt-10 ${mode === "static" ? "" : "hidden motion-reduce:block [@media(max-height:480px)]:block"}`}>
        <div className="mx-auto max-w-3xl"><Specimen /></div>
        <h2 className="mt-12 text-2xl font-bold tracking-tight sm:text-3xl">{t.howItWorks}</h2>
        <ol className="mt-6 border-t border-rule-strong">
          {STEPS.map(([title, body], i) => (
            <li key={title} className="grid grid-cols-[1.75rem_minmax(0,1fr)] items-baseline gap-x-4 gap-y-1.5 border-b border-rule py-5 sm:grid-cols-[1.75rem_15rem_minmax(0,1fr)] sm:gap-x-8">
              <span className="figures grid h-7 w-7 place-items-center rounded-sm border border-green/40 bg-tint-2 text-sm font-bold text-green-deep">
                {i + 1}
              </span>
              <h3 className="leading-snug font-semibold">{title}</h3>
              <p className="col-start-2 leading-relaxed text-ink-2 sm:col-start-3">{body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
