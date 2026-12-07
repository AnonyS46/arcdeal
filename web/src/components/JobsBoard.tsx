"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useState } from "react";
import { formatUnits, zeroAddress } from "viem";
import { useAccount, useReadContract, useReadContracts } from "wagmi";
import { escrowAbi } from "@/config/abi";
import { deployment, TOKENS } from "@/config/contracts";
import { DealStatus, dealNo, figure, period, sameAddr, short, symbol } from "@/lib/format";
import { useCopy, useLang, type Lang } from "@/lib/i18n";
import { TrustBar, type Segment } from "./Cheque";
import { Icon } from "./Icon";
import { NotDeployed } from "./NotDeployed";
import { buttonBase, buttonStyles, inputBase } from "./ui";
import { WalletButton } from "./WalletButton";

type Deal = {
  client: `0x${string}`;
  freelancer: `0x${string}`;
  token: `0x${string}`;
  status: number;
  totalAmount: bigint;
  createdAt: bigint;
  deliveryPeriod: bigint;
  reviewPeriod: bigint;
  title: string;
  description: string;
};
type Proposal = { freelancer: `0x${string}`; withdrawn: boolean };
type Milestone = { amount: bigint };
type Job = { id: bigint; deal: Deal; proposals: number; applied: boolean; own: boolean; milestones: readonly Milestone[] };
type Sort = "new" | "budget" | "quiet";

const COPY = {
  en: {
    title: "Find work",
    intro: "Every job here is already paid for. The client locked the whole budget in the contract before posting, so the money exists before you start.",
    summary: (n: number) => (n === 1 ? "1 open job" : `${n} open jobs`),
    lockedTotal: "locked in total",
    search: "Search jobs",
    searchPlaceholder: "Search by title or description",
    currency: "Currency",
    all: "All",
    sort: "Sort",
    sorts: { new: "Newest first", budget: "Highest budget", quiet: "Fewest proposals" } as Record<Sort, string>,
    loading: "Loading jobs",
    none: "No open jobs right now.",
    noneBody: "When a client posts a job, it appears here with its budget already locked. Check back soon, or post one yourself if you are hiring.",
    postJob: "Post a job",
    noMatch: "No jobs match your search.",
    clear: "Clear search and filters",
    no: "No.",
    posted: "Posted",
    from: "From",
    milestones: (n: number) => (n === 1 ? "1 milestone" : `${n} milestones`),
    deliver: (p: string) => `deliver within ${p}`,
    review: (p: string) => `${p} review`,
    proposals: (n: number) => (n === 0 ? "No proposals yet" : n === 1 ? "1 proposal" : `${n} proposals`),
    yourJob: "Your job",
    applied: "You applied",
    locked: "locked",
    open: "Read and apply",
    openOwn: "Review proposals",
    openApplied: "See your proposal",
    howTitle: "How applying works",
    how: [
      ["The money is already there.", "The full budget sits in the escrow contract, not with the client. Nobody can take it back while you work, except for a milestone you miss the deadline on."],
      ["Send a short letter.", "Say why you fit and how you would do it. The client reads the letters and hires one person."],
      ["Get paid per milestone.", "Each approved milestone pays you at once. If the client goes quiet after you submit, you can claim the payment when the review time ends."],
    ] as [string, string][],
    connect: "Connect a wallet to apply. You need one to send a proposal and to be paid.",
    clientNote: "Hiring instead?",
  },
  vi: {
    title: "Tìm việc",
    intro: "Job nào ở đây cũng đã được trả trước. Khách hàng khoá toàn bộ ngân sách vào hợp đồng rồi mới đăng, nên tiền có sẵn trước khi bạn bắt tay làm.",
    summary: (n: number) => `${n} job đang mở`,
    lockedTotal: "đã khoá tổng cộng",
    search: "Tìm job",
    searchPlaceholder: "Tìm theo tiêu đề hoặc mô tả",
    currency: "Loại tiền",
    all: "Tất cả",
    sort: "Sắp xếp",
    sorts: { new: "Mới nhất", budget: "Ngân sách cao nhất", quiet: "Ít đề xuất nhất" } as Record<Sort, string>,
    loading: "Đang tải job",
    none: "Hiện chưa có job nào đang mở.",
    noneBody: "Khi khách hàng đăng job, job sẽ hiện ở đây với ngân sách đã khoá sẵn. Hãy quay lại sau, hoặc tự đăng job nếu bạn đang cần thuê người.",
    postJob: "Đăng job",
    noMatch: "Không có job nào khớp với tìm kiếm.",
    clear: "Xoá tìm kiếm và bộ lọc",
    no: "Số",
    posted: "Đăng",
    from: "Từ",
    milestones: (n: number) => `${n} mốc`,
    deliver: (p: string) => `giao trong ${p}`,
    review: (p: string) => `duyệt trong ${p}`,
    proposals: (n: number) => (n === 0 ? "Chưa có đề xuất" : `${n} đề xuất`),
    yourJob: "Job của bạn",
    applied: "Bạn đã ứng tuyển",
    locked: "đã khoá",
    open: "Xem và ứng tuyển",
    openOwn: "Xem đề xuất",
    openApplied: "Xem đề xuất của bạn",
    howTitle: "Ứng tuyển thế nào",
    how: [
      ["Tiền đã có sẵn.", "Toàn bộ ngân sách nằm trong hợp đồng ký quỹ, không nằm ở khách hàng. Không ai lấy lại được khi bạn đang làm, trừ mốc bạn để trễ hạn giao."],
      ["Gửi một thư ngắn.", "Nói vì sao bạn hợp và bạn sẽ làm thế nào. Khách hàng đọc các thư và thuê một người."],
      ["Nhận tiền theo từng mốc.", "Mốc nào được duyệt là bạn nhận tiền ngay. Nếu khách hàng im lặng sau khi bạn nộp, bạn tự nhận tiền khi hết thời gian duyệt."],
    ] as [string, string][],
    connect: "Kết nối ví để ứng tuyển. Bạn cần ví để gửi đề xuất và nhận tiền.",
    clientNote: "Bạn đang cần thuê người?",
  },
};

/** "3 days ago" in the page language; empty until the clock is known after mount. */
function ago(seconds: number, now: number, lang: Lang) {
  if (!now || !seconds) return "";
  const rtf = new Intl.RelativeTimeFormat(lang === "vi" ? "vi" : "en", { numeric: "auto" });
  const diff = seconds - now;
  const abs = Math.abs(diff);
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  return rtf.format(Math.round(diff / 86400), "day");
}

/** Open jobs: funded deals with no freelancer yet. */
export function JobsBoard() {
  const { address, isConnected } = useAccount();
  const { lang } = useLang();
  const t = useCopy(COPY);
  const escrow = deployment?.escrow;

  const [query, setQuery] = useState("");
  const [token, setToken] = useState<string>("all");
  const [sort, setSort] = useState<Sort>("new");
  const [now, setNow] = useState(0);
  // Read the clock after mount only, so prerendering never does; refresh "posted … ago" each minute.
  useEffect(() => {
    const tick = () => setNow(Math.floor(Date.now() / 1000));
    tick();
    const timer = setInterval(tick, 60_000);
    return () => clearInterval(timer);
  }, []);

  const ids = useReadContract({ address: escrow, abi: escrowAbi, functionName: "getJobs", query: { enabled: !!escrow } });
  const idList = useMemo(() => [...(ids.data ?? [])], [ids.data]);
  const reads = useReadContracts({
    contracts: idList.flatMap((id) => [
      { address: escrow!, abi: escrowAbi, functionName: "getDeal" as const, args: [id] as const },
      { address: escrow!, abi: escrowAbi, functionName: "getProposals" as const, args: [id] as const },
      { address: escrow!, abi: escrowAbi, functionName: "getMilestones" as const, args: [id] as const },
    ]),
    query: { enabled: idList.length > 0 },
  });

  const jobs: Job[] = useMemo(
    () =>
      idList.flatMap((id, i) => {
        const deal = reads.data?.[i * 3]?.result as Deal | undefined;
        if (!deal || deal.status !== DealStatus.Open || !sameAddr(deal.freelancer, zeroAddress)) return [];
        const proposals = (reads.data?.[i * 3 + 1]?.result ?? []) as readonly Proposal[];
        const milestones = (reads.data?.[i * 3 + 2]?.result ?? []) as readonly Milestone[];
        return [
          {
            id,
            deal,
            milestones,
            proposals: proposals.filter((p) => !p.withdrawn).length,
            applied: proposals.some((p) => !p.withdrawn && sameAddr(p.freelancer, address)),
            own: sameAddr(deal.client, address),
          },
        ];
      }),
    [idList, reads.data, address],
  );

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = jobs.filter(
      (j) =>
        (token === "all" || sameAddr(j.deal.token, token)) &&
        (!q || j.deal.title.toLowerCase().includes(q) || j.deal.description.toLowerCase().includes(q)),
    );
    // Budgets compare in whole units; both tokens use 6 decimals.
    const value = (j: Job) => Number(formatUnits(j.deal.totalAmount, 6));
    return list.sort((a, b) =>
      sort === "budget" ? value(b) - value(a) : sort === "quiet" ? a.proposals - b.proposals || Number(b.id - a.id) : Number(b.id - a.id),
    );
  }, [jobs, query, token, sort]);

  // Locked money per currency, for the summary line.
  const totals = TOKENS.map((tk) => ({
    symbol: tk.symbol,
    address: tk.address,
    amount: jobs.filter((j) => sameAddr(j.deal.token, tk.address)).reduce((sum, j) => sum + j.deal.totalAmount, 0n),
  })).filter((x) => x.amount > 0n);

  if (!deployment) return <NotDeployed />;
  const loading = ids.isLoading || reads.isLoading;
  const filtered = query.trim() !== "" || token !== "all";

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-10">
      <div className="min-w-0 space-y-5">
        <header className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t.title}</h1>
          <p className="max-w-[62ch] text-sm leading-relaxed text-ink-2">{t.intro}</p>
          {!loading && jobs.length > 0 && (
            <p className="flex flex-wrap items-baseline gap-x-2 pt-1 text-sm text-ink-2">
              <span className="font-semibold text-ink">{t.summary(jobs.length)}</span>
              <span className="text-rule-strong" aria-hidden>·</span>
              {totals.map((x, i) => (
                <span key={x.symbol}>
                  {i > 0 && <span className="text-ink-3"> + </span>}
                  <span className="figures font-bold text-ink">{figure(x.amount, x.address)}</span> {x.symbol}
                </span>
              ))}
              <span>{t.lockedTotal}</span>
            </p>
          )}
        </header>

        {!loading && jobs.length > 0 && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">{t.search}</span>
              <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-3" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className={`w-full pl-9 ${inputBase}`}
              />
            </label>
            <div className="flex gap-2">
              {TOKENS.length > 1 && (
                <div role="group" aria-label={t.currency} className="flex min-h-10 items-center rounded-md border border-rule-strong bg-sheet p-0.5 text-sm font-semibold">
                  {[{ key: "all", label: t.all }, ...TOKENS.map((tk) => ({ key: tk.address as string, label: tk.symbol as string }))].map((o) => (
                    <button
                      key={o.key}
                      type="button"
                      aria-pressed={token === o.key}
                      onClick={() => setToken(o.key)}
                      className={`min-h-8 rounded-sm px-2.5 transition-colors duration-150 ${token === o.key ? "bg-green text-white" : "text-ink-2 hover:text-ink"}`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              )}
              <label className="min-w-0 flex-1 sm:flex-none">
                <span className="sr-only">{t.sort}</span>
                <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={`w-full ${inputBase}`}>
                  {(Object.keys(t.sorts) as Sort[]).map((k) => (
                    <option key={k} value={k}>
                      {t.sorts[k]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        )}

        {loading ? (
          <div className="divide-y divide-rule overflow-hidden rounded-md border border-rule bg-sheet" aria-busy aria-label={t.loading}>
            {[0, 1, 2].map((k) => (
              <div key={k} className="space-y-2.5 px-5 py-5">
                <div className="h-3 w-24 animate-pulse rounded-sm bg-tint" />
                <div className="h-4 w-2/3 animate-pulse rounded-sm bg-tint" />
                <div className="h-3 w-1/2 animate-pulse rounded-sm bg-tint-2" />
                <div className="h-2 w-full animate-pulse rounded-sm bg-tint-2" />
              </div>
            ))}
          </div>
        ) : jobs.length === 0 ? (
          <div className="space-y-3 rounded-md border border-dashed border-rule-strong bg-sheet px-5 py-7">
            <p className="font-semibold text-ink">{t.none}</p>
            <p className="max-w-[60ch] text-sm leading-relaxed text-ink-2">{t.noneBody}</p>
            <Link href="/deals/new" className={`${buttonBase} ${buttonStyles.ghost}`}>
              <Icon name="plus" /> {t.postJob}
            </Link>
          </div>
        ) : shown.length === 0 ? (
          <div className="space-y-3 rounded-md border border-dashed border-rule-strong bg-sheet px-5 py-7">
            <p className="font-semibold text-ink">{t.noMatch}</p>
            {filtered && (
              <button type="button" onClick={() => { setQuery(""); setToken("all"); }} className={`${buttonBase} ${buttonStyles.ghost}`}>
                {t.clear}
              </button>
            )}
          </div>
        ) : (
          <ul className="overflow-hidden rounded-md border border-rule bg-sheet">
            {shown.map((job, i) => (
              <Fragment key={job.id.toString()}>
                {i > 0 && <li className="perforation mx-4" aria-hidden />}
                <li>
                  <JobSlip job={job} now={now} lang={lang} />
                </li>
              </Fragment>
            ))}
          </ul>
        )}
      </div>

      <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start" aria-labelledby="how-title">
        <div className="rounded-md border border-rule bg-tint-2 px-5 py-5">
          <h2 id="how-title" className="font-bold text-ink">{t.howTitle}</h2>
          <dl className="mt-3 space-y-3 text-sm leading-relaxed">
            {t.how.map(([term, body]) => (
              <div key={term}>
                <dt className="font-semibold text-ink">{term}</dt>
                <dd className="text-ink-2">{body}</dd>
              </div>
            ))}
          </dl>
          {!isConnected && (
            <div className="mt-4 space-y-2.5 border-t border-rule pt-4">
              <p className="text-sm text-ink-2">{t.connect}</p>
              <WalletButton />
            </div>
          )}
        </div>
        <p className="px-1 text-sm text-ink-2">
          {t.clientNote}{" "}
          <Link href="/deals/new" className="font-semibold text-green-deep underline decoration-green/40 underline-offset-4 hover:decoration-green">
            {t.postJob}
          </Link>
        </p>
      </aside>
    </div>
  );
}

/** One open job, drawn as a cheque slip: who pays, how much is locked, and how it is split into milestones. */
function JobSlip({ job, now, lang }: { job: Job; now: number; lang: Lang }) {
  const t = useCopy(COPY);
  const { id, deal, milestones } = job;
  const posted = ago(Number(deal.createdAt), now, lang);
  const segments: Segment[] = milestones.length
    ? milestones.map((m, k) => ({ key: String(k), amount: m.amount, state: "held" }))
    : [{ key: "all", amount: deal.totalAmount, state: "held" }];
  const cta = job.own ? t.openOwn : job.applied ? t.openApplied : t.open;

  return (
    <Link href={`/deals/${id}`} className="group block px-4 py-5 transition-colors duration-150 hover:bg-tint-2/60 focus-visible:bg-tint-2 sm:px-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0 space-y-1.5">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-3">
            <span>{t.no} <span className="figures">{dealNo(id)}</span></span>
            {posted && (
              <>
                <span aria-hidden>·</span>
                <span>{t.posted} {posted}</span>
              </>
            )}
            {(job.own || job.applied) && (
              <span className="inline-flex items-center gap-1 rounded-sm border border-green/50 bg-tint-2 px-1.5 py-px font-semibold text-green-deep">
                <Icon name="check" className="h-3 w-3" />
                {job.own ? t.yourJob : t.applied}
              </span>
            )}
          </p>
          <h3 className="text-base font-semibold text-ink text-pretty group-hover:underline sm:text-lg">{deal.title}</h3>
          {deal.description && <p className="line-clamp-2 max-w-[65ch] text-sm leading-relaxed text-ink-2">{deal.description}</p>}
        </div>

        {/* The cheque's boxed amount, smaller. */}
        <div className="flex shrink-0 items-baseline gap-2 self-start rounded-sm border border-ink/70 bg-sheet px-3 py-2 sm:block sm:text-right">
          <p className="figures text-lg leading-none font-bold text-ink sm:text-xl">{figure(deal.totalAmount, deal.token)}</p>
          <p className="flex items-center gap-1 text-xs text-ink-3 sm:mt-1 sm:justify-end">
            <Icon name="lock" className="h-3 w-3" />
            {symbol(deal.token)} {t.locked}
          </p>
        </div>
      </div>

      <div className="mt-4">
        <TrustBar segments={segments} total={deal.totalAmount} size="sm" />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
        <p className="flex flex-wrap items-center gap-x-1.5 text-ink-2">
          <span>{t.milestones(milestones.length || 1)}</span>
          <span className="text-rule-strong" aria-hidden>·</span>
          <span>{t.deliver(period(Number(deal.deliveryPeriod), lang))}</span>
          <span className="text-rule-strong" aria-hidden>·</span>
          <span>{t.review(period(Number(deal.reviewPeriod), lang))}</span>
          <span className="text-rule-strong" aria-hidden>·</span>
          <span>{t.from} <span className="figures">{short(deal.client)}</span></span>
        </p>
        <p className="flex items-center gap-3">
          <span className={job.proposals === 0 ? "text-green-deep" : "text-ink-2"}>{t.proposals(job.proposals)}</span>
          <span className="inline-flex items-center gap-1 font-semibold text-green-deep">
            {cta}
            <Icon name="arrow" className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
          </span>
        </p>
      </div>
    </Link>
  );
}
