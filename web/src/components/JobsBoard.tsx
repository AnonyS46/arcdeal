"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { formatUnits, zeroAddress } from "viem";
import { useAccount, useReadContract, useReadContracts } from "wagmi";
import { escrowAbi } from "@/config/abi";
import { deployment, TOKENS } from "@/config/contracts";
import { DealStatus, dealNo, figure, period, sameAddr, short, symbol } from "@/lib/format";
import { useCopy, useLang, type Lang } from "@/lib/i18n";
import { CATEGORIES, categoryName, LEVELS, levelName, parseSkills } from "@/lib/listing";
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
  category: number;
  level: number;
  skills: string;
};
type Proposal = { freelancer: `0x${string}`; withdrawn: boolean };
type Milestone = { amount: bigint };
type Job = {
  id: bigint;
  deal: Deal;
  milestones: readonly Milestone[];
  skills: string[];
  budget: number; // whole units; both tokens use 6 decimals
  proposals: number;
  applied: boolean;
  own: boolean;
};

type Sort = "new" | "budgetHigh" | "budgetLow" | "quiet";

// Each filter is a list of buckets; a job matches a filter when it falls in any chosen bucket.
const DAY = 86400;
const BUDGETS = [
  { key: "b0", min: 0, max: 100 },
  { key: "b1", min: 100, max: 500 },
  { key: "b2", min: 500, max: 1000 },
  { key: "b3", min: 1000, max: Infinity },
] as const;
const POSTED = [
  { key: "any", within: Infinity },
  { key: "24h", within: DAY },
  { key: "3d", within: 3 * DAY },
  { key: "7d", within: 7 * DAY },
  { key: "30d", within: 30 * DAY },
] as const;
const LENGTHS = [
  { key: "l0", min: 0, max: 7 * DAY },
  { key: "l1", min: 7 * DAY + 1, max: 30 * DAY },
  { key: "l2", min: 30 * DAY + 1, max: 90 * DAY },
  { key: "l3", min: 90 * DAY + 1, max: Infinity },
] as const;
const PROPOSALS = [
  { key: "p0", min: 0, max: 0 },
  { key: "p1", min: 1, max: 4 },
  { key: "p2", min: 5, max: 9 },
  { key: "p3", min: 10, max: Infinity },
] as const;

type PostedKey = (typeof POSTED)[number]["key"];
type Filters = {
  query: string;
  token: string; // "all" or a token address
  categories: number[];
  levels: number[];
  budgets: string[];
  posted: PostedKey;
  lengths: string[];
  proposals: string[];
  skill: string; // one skill picked from a job, "" for none
};
const EMPTY: Filters = { query: "", token: "all", categories: [], levels: [], budgets: [], posted: "any", lengths: [], proposals: [], skill: "" };

const COPY = {
  en: {
    title: "Find work",
    intro: "Every job here is already paid for. The client locked the whole budget in the contract before posting, so the money exists before you start.",
    summary: (n: number) => (n === 1 ? "1 open job" : `${n} open jobs`),
    lockedTotal: "locked in total",
    search: "Search jobs",
    searchPlaceholder: "Search titles, descriptions and skills",
    filters: "Filters",
    showFilters: (n: number) => (n ? `Filters (${n})` : "Filters"),
    hideFilters: "Hide filters",
    clearAll: "Clear all",
    currency: "Currency",
    all: "All",
    category: "Category",
    level: "Experience level",
    budget: "Budget",
    budgets: { b0: "Under 100", b1: "100 to 500", b2: "500 to 1,000", b3: "1,000 and up" } as Record<string, string>,
    posted: "Posted",
    postedOpts: { any: "Any time", "24h": "Last 24 hours", "3d": "Last 3 days", "7d": "Last 7 days", "30d": "Last 30 days" } as Record<PostedKey, string>,
    length: "Time to deliver",
    lengths: { l0: "Up to a week", l1: "Up to a month", l2: "1 to 3 months", l3: "Over 3 months" } as Record<string, string>,
    proposalsFilter: "Proposals so far",
    proposalOpts: { p0: "None yet", p1: "1 to 4", p2: "5 to 9", p3: "10 or more" } as Record<string, string>,
    skill: "Skill",
    removeFilter: (name: string) => `Remove filter: ${name}`,
    sort: "Sort",
    sorts: { new: "Newest first", budgetHigh: "Highest budget", budgetLow: "Lowest budget", quiet: "Fewest proposals" } as Record<Sort, string>,
    results: (n: number) => (n === 1 ? "1 job" : `${n} jobs`),
    loading: "Loading jobs",
    none: "No open jobs right now.",
    noneBody: "When a client posts a job, it appears here with its budget already locked. Check back soon, or post one yourself if you are hiring.",
    postJob: "Post a job",
    noMatch: "No jobs match these filters.",
    noMatchBody: "Remove a filter or two, or search with fewer words.",
    no: "No.",
    postedAgo: "Posted",
    from: "From",
    milestones: (n: number) => (n === 1 ? "1 milestone" : `${n} milestones`),
    deliver: (p: string) => `deliver within ${p}`,
    proposals: (n: number) => (n === 0 ? "No proposals yet" : n === 1 ? "1 proposal" : `${n} proposals`),
    yourJob: "Your job",
    applied: "You applied",
    locked: "locked",
    open: "Read and apply",
    openOwn: "Review proposals",
    openApplied: "See your proposal",
    filterSkill: (s: string) => `Show jobs that need ${s}`,
    howTitle: "How applying works",
    how: [
      ["The money is already there.", "The full budget sits in the escrow contract, not with the client. Nobody can take it back while you work, except for a milestone you miss the deadline on."],
      ["Send a short letter.", "Say why you fit and how you would do it. The client reads the letters and hires one person."],
      ["Get paid per milestone.", "Each approved milestone pays you at once. If the client goes quiet after you submit, you can claim the payment when the review time ends."],
    ] as [string, string][],
    connect: "Connect a wallet to apply. You need one to send a proposal and to be paid.",
  },
  vi: {
    title: "Tìm việc",
    intro: "Job nào ở đây cũng đã được trả trước. Khách hàng khoá toàn bộ ngân sách vào hợp đồng rồi mới đăng, nên tiền có sẵn trước khi bạn bắt tay làm.",
    summary: (n: number) => `${n} job đang mở`,
    lockedTotal: "đã khoá tổng cộng",
    search: "Tìm job",
    searchPlaceholder: "Tìm theo tiêu đề, mô tả và kỹ năng",
    filters: "Bộ lọc",
    showFilters: (n: number) => (n ? `Bộ lọc (${n})` : "Bộ lọc"),
    hideFilters: "Ẩn bộ lọc",
    clearAll: "Xoá hết",
    currency: "Loại tiền",
    all: "Tất cả",
    category: "Danh mục",
    level: "Cấp độ kinh nghiệm",
    budget: "Ngân sách",
    budgets: { b0: "Dưới 100", b1: "100 đến 500", b2: "500 đến 1.000", b3: "Từ 1.000 trở lên" } as Record<string, string>,
    posted: "Thời gian đăng",
    postedOpts: { any: "Bất kỳ lúc nào", "24h": "24 giờ qua", "3d": "3 ngày qua", "7d": "7 ngày qua", "30d": "30 ngày qua" } as Record<PostedKey, string>,
    length: "Thời hạn giao",
    lengths: { l0: "Tối đa 1 tuần", l1: "Tối đa 1 tháng", l2: "1 đến 3 tháng", l3: "Trên 3 tháng" } as Record<string, string>,
    proposalsFilter: "Số đề xuất hiện có",
    proposalOpts: { p0: "Chưa có", p1: "1 đến 4", p2: "5 đến 9", p3: "Từ 10 trở lên" } as Record<string, string>,
    skill: "Kỹ năng",
    removeFilter: (name: string) => `Bỏ bộ lọc: ${name}`,
    sort: "Sắp xếp",
    sorts: { new: "Mới nhất", budgetHigh: "Ngân sách cao nhất", budgetLow: "Ngân sách thấp nhất", quiet: "Ít đề xuất nhất" } as Record<Sort, string>,
    results: (n: number) => `${n} job`,
    loading: "Đang tải job",
    none: "Hiện chưa có job nào đang mở.",
    noneBody: "Khi khách hàng đăng job, job sẽ hiện ở đây với ngân sách đã khoá sẵn. Hãy quay lại sau, hoặc tự đăng job nếu bạn đang cần thuê người.",
    postJob: "Đăng job",
    noMatch: "Không có job nào khớp với bộ lọc.",
    noMatchBody: "Bỏ bớt một vài bộ lọc, hoặc tìm với ít từ hơn.",
    no: "Số",
    postedAgo: "Đăng",
    from: "Từ",
    milestones: (n: number) => `${n} mốc`,
    deliver: (p: string) => `giao trong ${p}`,
    proposals: (n: number) => (n === 0 ? "Chưa có đề xuất" : `${n} đề xuất`),
    yourJob: "Job của bạn",
    applied: "Bạn đã ứng tuyển",
    locked: "đã khoá",
    open: "Xem và ứng tuyển",
    openOwn: "Xem đề xuất",
    openApplied: "Xem đề xuất của bạn",
    filterSkill: (s: string) => `Xem các job cần ${s}`,
    howTitle: "Ứng tuyển thế nào",
    how: [
      ["Tiền đã có sẵn.", "Toàn bộ ngân sách nằm trong hợp đồng ký quỹ, không nằm ở khách hàng. Không ai lấy lại được khi bạn đang làm, trừ mốc bạn để trễ hạn giao."],
      ["Gửi một thư ngắn.", "Nói vì sao bạn hợp và bạn sẽ làm thế nào. Khách hàng đọc các thư và thuê một người."],
      ["Nhận tiền theo từng mốc.", "Mốc nào được duyệt là bạn nhận tiền ngay. Nếu khách hàng im lặng sau khi bạn nộp, bạn tự nhận tiền khi hết thời gian duyệt."],
    ] as [string, string][],
    connect: "Kết nối ví để ứng tuyển. Bạn cần ví để gửi đề xuất và nhận tiền.",
  },
};
type Copy = typeof COPY.en;

/** "3 days ago" in the page language; empty until the clock is known after mount. */
function ago(seconds: number, now: number, lang: Lang) {
  if (!now || !seconds) return "";
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
  const diff = seconds - now;
  const abs = Math.abs(diff);
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < DAY) return rtf.format(Math.round(diff / 3600), "hour");
  return rtf.format(Math.round(diff / DAY), "day");
}

const inRange = (v: number, b: { min: number; max: number }) => v >= b.min && v <= b.max;
const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/** Does a job pass every filter? `skip` leaves one filter out, to count what choosing in it would give. */
function matches(j: Job, f: Filters, now: number, skip?: keyof Filters) {
  const q = f.query.trim().toLowerCase();
  const d = j.deal;
  const age = now ? now - Number(d.createdAt) : 0;
  const posted = POSTED.find((p) => p.key === f.posted)!;
  return (
    (skip === "query" || !q || [d.title, d.description, d.skills].some((s) => s.toLowerCase().includes(q))) &&
    (skip === "token" || f.token === "all" || sameAddr(d.token, f.token)) &&
    (skip === "categories" || !f.categories.length || f.categories.includes(d.category)) &&
    (skip === "levels" || !f.levels.length || f.levels.includes(d.level)) &&
    (skip === "budgets" || !f.budgets.length || BUDGETS.some((b) => f.budgets.includes(b.key) && j.budget >= b.min && j.budget < b.max)) &&
    (skip === "posted" || !now || age <= posted.within) &&
    (skip === "lengths" || !f.lengths.length || LENGTHS.some((l) => f.lengths.includes(l.key) && inRange(Number(d.deliveryPeriod), l))) &&
    (skip === "proposals" || !f.proposals.length || PROPOSALS.some((p) => f.proposals.includes(p.key) && inRange(j.proposals, p))) &&
    (skip === "skill" || !f.skill || j.skills.some((s) => s.toLowerCase() === f.skill.toLowerCase()))
  );
}

/** Open jobs: funded deals with no freelancer yet, with search and filters. */
export function JobsBoard() {
  const { address, isConnected } = useAccount();
  const { lang } = useLang();
  const t = useCopy(COPY);
  const escrow = deployment?.escrow;

  const [f, setF] = useState<Filters>(EMPTY);
  const set = (patch: Partial<Filters>) => setF((cur) => ({ ...cur, ...patch }));
  const [sort, setSort] = useState<Sort>("new");
  const [showFilters, setShowFilters] = useState(false);

  // Read the clock after mount only, so prerendering never does; refresh "posted … ago" each minute.
  const [now, setNow] = useState(0);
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
        return [
          {
            id,
            deal,
            milestones: (reads.data?.[i * 3 + 2]?.result ?? []) as readonly Milestone[],
            skills: parseSkills(deal.skills),
            budget: Number(formatUnits(deal.totalAmount, 6)),
            proposals: proposals.filter((p) => !p.withdrawn).length,
            applied: proposals.some((p) => !p.withdrawn && sameAddr(p.freelancer, address)),
            own: sameAddr(deal.client, address),
          },
        ];
      }),
    [idList, reads.data, address],
  );

  const shown = useMemo(
    () =>
      jobs
        .filter((j) => matches(j, f, now))
        .sort((a, b) =>
          sort === "budgetHigh"
            ? b.budget - a.budget
            : sort === "budgetLow"
              ? a.budget - b.budget
              : sort === "quiet"
                ? a.proposals - b.proposals || Number(b.id - a.id)
                : Number(b.id - a.id),
        ),
    [jobs, f, now, sort],
  );

  /** How many jobs a choice would show, given every other filter. */
  const count = (key: keyof Filters, test: (j: Job) => boolean) => jobs.filter((j) => matches(j, f, now, key) && test(j)).length;

  // Locked money per currency, for the summary line.
  const totals = TOKENS.map((tk) => ({
    symbol: tk.symbol,
    address: tk.address,
    amount: jobs.filter((j) => sameAddr(j.deal.token, tk.address)).reduce((sum, j) => sum + j.deal.totalAmount, 0n),
  })).filter((x) => x.amount > 0n);

  // The filters in use, as removable chips.
  const chips: { key: string; label: string; remove: () => void }[] = [
    ...(f.token !== "all" ? [{ key: "token", label: TOKENS.find((tk) => sameAddr(tk.address, f.token))?.symbol ?? "", remove: () => set({ token: "all" }) }] : []),
    ...f.categories.map((c) => ({ key: `c${c}`, label: categoryName(c, lang), remove: () => set({ categories: f.categories.filter((x) => x !== c) }) })),
    ...f.levels.map((l) => ({ key: `l${l}`, label: levelName(l, lang), remove: () => set({ levels: f.levels.filter((x) => x !== l) }) })),
    ...f.budgets.map((b) => ({ key: b, label: t.budgets[b], remove: () => set({ budgets: f.budgets.filter((x) => x !== b) }) })),
    ...(f.posted !== "any" ? [{ key: "posted", label: t.postedOpts[f.posted], remove: () => set({ posted: "any" }) }] : []),
    ...f.lengths.map((l) => ({ key: l, label: t.lengths[l], remove: () => set({ lengths: f.lengths.filter((x) => x !== l) }) })),
    ...f.proposals.map((p) => ({ key: p, label: `${t.proposalsFilter}: ${t.proposalOpts[p]}`, remove: () => set({ proposals: f.proposals.filter((x) => x !== p) }) })),
    ...(f.skill ? [{ key: "skill", label: f.skill, remove: () => set({ skill: "" }) }] : []),
  ];

  if (!deployment) return <NotDeployed />;
  const loading = ids.isLoading || reads.isLoading;
  const hasJobs = !loading && jobs.length > 0;

  const filterPanel = (
    <div className="space-y-6">
      {TOKENS.length > 1 && (
        <FilterGroup title={t.currency}>
          <div role="group" aria-label={t.currency} className="flex rounded-md border border-rule-strong bg-sheet p-0.5 text-sm font-semibold">
            {[{ key: "all", label: t.all }, ...TOKENS.map((tk) => ({ key: tk.address as string, label: tk.symbol as string }))].map((o) => (
              <button
                key={o.key}
                type="button"
                aria-pressed={f.token === o.key}
                onClick={() => set({ token: o.key })}
                className={`min-h-8 flex-1 rounded-sm px-2 transition-colors duration-150 ${f.token === o.key ? "bg-green text-white" : "text-ink-2 hover:text-ink"}`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </FilterGroup>
      )}
      <FilterGroup title={t.category}>
        {CATEGORIES.map((c, i) => (
          <Check key={c.en} checked={f.categories.includes(i)} onChange={() => set({ categories: toggle(f.categories, i) })} label={c[lang]} count={count("categories", (j) => j.deal.category === i)} />
        ))}
      </FilterGroup>
      <FilterGroup title={t.level}>
        {LEVELS.map((l, i) => (
          <Check key={l.en} checked={f.levels.includes(i)} onChange={() => set({ levels: toggle(f.levels, i) })} label={l[lang]} count={count("levels", (j) => j.deal.level === i)} />
        ))}
      </FilterGroup>
      <FilterGroup title={t.budget}>
        {BUDGETS.map((b) => (
          <Check key={b.key} checked={f.budgets.includes(b.key)} onChange={() => set({ budgets: toggle<string>(f.budgets, b.key) })} label={t.budgets[b.key]} count={count("budgets", (j) => j.budget >= b.min && j.budget < b.max)} />
        ))}
      </FilterGroup>
      <FilterGroup title={t.posted}>
        {POSTED.map((p) => (
          <Radio key={p.key} name="posted" checked={f.posted === p.key} onChange={() => set({ posted: p.key })} label={t.postedOpts[p.key]} count={p.key === "any" ? undefined : count("posted", (j) => !now || now - Number(j.deal.createdAt) <= p.within)} />
        ))}
      </FilterGroup>
      <FilterGroup title={t.length}>
        {LENGTHS.map((l) => (
          <Check key={l.key} checked={f.lengths.includes(l.key)} onChange={() => set({ lengths: toggle<string>(f.lengths, l.key) })} label={t.lengths[l.key]} count={count("lengths", (j) => inRange(Number(j.deal.deliveryPeriod), l))} />
        ))}
      </FilterGroup>
      <FilterGroup title={t.proposalsFilter}>
        {PROPOSALS.map((p) => (
          <Check key={p.key} checked={f.proposals.includes(p.key)} onChange={() => set({ proposals: toggle<string>(f.proposals, p.key) })} label={t.proposalOpts[p.key]} count={count("proposals", (j) => inRange(j.proposals, p))} />
        ))}
      </FilterGroup>
    </div>
  );

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t.title}</h1>
        <p className="max-w-[62ch] text-sm leading-relaxed text-ink-2">{t.intro}</p>
        {hasJobs && (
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

      <div className={hasJobs ? "grid gap-8 lg:grid-cols-[14.5rem_minmax(0,1fr)]" : ""}>
        {hasJobs && (
          <aside aria-label={t.filters} className="max-lg:hidden">
            <div className="flex items-baseline justify-between pb-4">
              <h2 className="font-bold text-ink">{t.filters}</h2>
              {chips.length > 0 && (
                <button type="button" onClick={() => setF({ ...EMPTY, query: f.query })} className="text-sm font-semibold text-green-deep underline decoration-green/40 underline-offset-4 hover:decoration-green">
                  {t.clearAll}
                </button>
              )}
            </div>
            {filterPanel}
          </aside>
        )}

        <div className="min-w-0 space-y-4">
          {hasJobs && (
            <>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <label className="relative min-w-0 flex-1">
                  <span className="sr-only">{t.search}</span>
                  <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-3" />
                  <input type="search" value={f.query} onChange={(e) => set({ query: e.target.value })} placeholder={t.searchPlaceholder} className={`w-full pl-9 ${inputBase}`} />
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    aria-expanded={showFilters}
                    aria-controls="mobile-filters"
                    onClick={() => setShowFilters((v) => !v)}
                    className={`${buttonBase} ${buttonStyles.ghost} flex-1 lg:hidden`}
                  >
                    {showFilters ? t.hideFilters : t.showFilters(chips.length)}
                  </button>
                  <label className="min-w-0 flex-1 sm:flex-none">
                    <span className="sr-only">{t.sort}</span>
                    <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={`w-full ${inputBase}`}>
                      {(Object.keys(t.sorts) as Sort[]).map((k) => (
                        <option key={k} value={k}>{t.sorts[k]}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              {showFilters && (
                <div id="mobile-filters" className="rounded-md border border-rule bg-sheet p-4 lg:hidden">
                  {filterPanel}
                  <button type="button" onClick={() => setShowFilters(false)} className={`${buttonBase} ${buttonStyles.primary} mt-6 w-full`}>
                    {t.results(shown.length)}
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2" aria-live="polite">
                <span className="text-sm font-semibold text-ink">{t.results(shown.length)}</span>
                {chips.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={c.remove}
                    aria-label={t.removeFilter(c.label)}
                    className="inline-flex min-h-8 items-center gap-1 rounded-sm border border-green/50 bg-tint-2 py-0.5 pr-1.5 pl-2 text-xs font-semibold text-green-deep transition-colors hover:border-green hover:bg-tint"
                  >
                    {c.label}
                    <Icon name="x" className="h-3.5 w-3.5" />
                  </button>
                ))}
                {chips.length > 0 && (
                  <button type="button" onClick={() => setF({ ...EMPTY, query: f.query })} className="min-h-8 px-1 text-xs font-semibold text-ink-2 underline underline-offset-4 hover:text-ink lg:hidden">
                    {t.clearAll}
                  </button>
                )}
              </div>
            </>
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
              <p className="text-sm text-ink-2">{t.noMatchBody}</p>
              <button type="button" onClick={() => setF(EMPTY)} className={`${buttonBase} ${buttonStyles.ghost}`}>
                {t.clearAll}
              </button>
            </div>
          ) : (
            <ul className="overflow-hidden rounded-md border border-rule bg-sheet">
              {shown.map((job, i) => (
                <Fragment key={job.id.toString()}>
                  {i > 0 && <li className="perforation mx-4" aria-hidden />}
                  <li>
                    <JobSlip job={job} now={now} lang={lang} t={t} activeSkill={f.skill} onSkill={(s) => set({ skill: f.skill.toLowerCase() === s.toLowerCase() ? "" : s })} />
                  </li>
                </Fragment>
              ))}
            </ul>
          )}

          <section aria-labelledby="how-title" className="rounded-md border border-rule bg-tint-2 px-5 py-5">
            <h2 id="how-title" className="font-bold text-ink">{t.howTitle}</h2>
            <dl className="mt-3 grid gap-4 text-sm leading-relaxed sm:grid-cols-3">
              {t.how.map(([term, body]) => (
                <div key={term}>
                  <dt className="font-semibold text-ink">{term}</dt>
                  <dd className="text-ink-2">{body}</dd>
                </div>
              ))}
            </dl>
            {!isConnected && (
              <div className="mt-4 flex flex-col gap-3 border-t border-rule pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-ink-2">{t.connect}</p>
                <WalletButton />
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function FilterGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-1">
      <legend className="pb-2 text-sm font-semibold text-ink">{title}</legend>
      {children}
    </fieldset>
  );
}

const optionRow = "flex min-h-9 cursor-pointer items-center gap-2.5 rounded-sm px-1 text-sm text-ink-2 hover:text-ink has-[:checked]:text-ink";

function Count({ n }: { n?: number }) {
  return n === undefined ? null : <span className={`figures ml-auto text-xs ${n === 0 ? "text-ink-3/70" : "text-ink-3"}`}>{n}</span>;
}

function Check({ checked, onChange, label, count }: { checked: boolean; onChange: () => void; label: string; count?: number }) {
  return (
    <label className={optionRow}>
      <input type="checkbox" checked={checked} onChange={onChange} className="h-4 w-4 shrink-0 accent-[#2e6b57]" />
      <span className={checked ? "font-semibold" : ""}>{label}</span>
      <Count n={count} />
    </label>
  );
}

function Radio({ name, checked, onChange, label, count }: { name: string; checked: boolean; onChange: () => void; label: string; count?: number }) {
  return (
    <label className={optionRow}>
      <input type="radio" name={name} checked={checked} onChange={onChange} className="h-4 w-4 shrink-0 accent-[#2e6b57]" />
      <span className={checked ? "font-semibold" : ""}>{label}</span>
      <Count n={count} />
    </label>
  );
}

/**
 * One open job, drawn as a cheque slip: who pays, how much is locked, and how it is split
 * into milestones. The title link covers the whole slip; the skill buttons sit above it.
 */
function JobSlip({ job, now, lang, t, activeSkill, onSkill }: { job: Job; now: number; lang: Lang; t: Copy; activeSkill: string; onSkill: (s: string) => void }) {
  const { id, deal, milestones } = job;
  const posted = ago(Number(deal.createdAt), now, lang);
  const segments: Segment[] = milestones.length
    ? milestones.map((m, k) => ({ key: String(k), amount: m.amount, state: "held" }))
    : [{ key: "all", amount: deal.totalAmount, state: "held" }];
  const cta = job.own ? t.openOwn : job.applied ? t.openApplied : t.open;

  return (
    <article className="group relative px-4 py-5 transition-colors duration-150 has-[a:focus-visible]:bg-tint-2 hover:bg-tint-2/60 sm:px-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0 space-y-1.5">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-3">
            <span className="font-semibold text-green-deep">{categoryName(deal.category, lang)}</span>
            <span aria-hidden>·</span>
            <span>{levelName(deal.level, lang)}</span>
            {posted && (
              <>
                <span aria-hidden>·</span>
                <span>{t.postedAgo} {posted}</span>
              </>
            )}
            {(job.own || job.applied) && (
              <span className="inline-flex items-center gap-1 rounded-sm border border-green/50 bg-tint-2 px-1.5 py-px font-semibold text-green-deep">
                <Icon name="check" className="h-3 w-3" />
                {job.own ? t.yourJob : t.applied}
              </span>
            )}
          </p>
          <h3 className="text-base font-semibold text-ink text-pretty sm:text-lg">
            <Link href={`/deals/${id}`} className="outline-none after:absolute after:inset-0 group-hover:underline">
              {deal.title}
            </Link>
          </h3>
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

      {job.skills.length > 0 && (
        <ul className="relative z-10 mt-3 flex flex-wrap gap-1.5">
          {job.skills.map((s) => {
            const on = activeSkill.toLowerCase() === s.toLowerCase();
            return (
              <li key={s}>
                <button
                  type="button"
                  onClick={() => onSkill(s)}
                  aria-pressed={on}
                  title={t.filterSkill(s)}
                  className={`min-h-7 rounded-sm border px-2 text-xs font-semibold transition-colors duration-150 ${
                    on ? "border-green bg-green text-white" : "border-rule-strong bg-sheet text-ink-2 hover:border-green hover:text-green-deep"
                  }`}
                >
                  {s}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-4">
        <TrustBar segments={segments} total={deal.totalAmount} size="sm" />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
        <p className="flex flex-wrap items-center gap-x-1.5 text-ink-2">
          <span>{t.milestones(milestones.length || 1)}</span>
          <span className="text-rule-strong" aria-hidden>·</span>
          <span>{t.deliver(period(Number(deal.deliveryPeriod), lang))}</span>
          <span className="text-rule-strong" aria-hidden>·</span>
          <span>
            {t.no} <span className="figures">{dealNo(id)}</span>, {t.from.toLowerCase()} <span className="figures">{short(deal.client)}</span>
          </span>
        </p>
        <p className="flex items-center gap-3">
          <span className={job.proposals === 0 ? "text-green-deep" : "text-ink-2"}>{t.proposals(job.proposals)}</span>
          <span className="inline-flex items-center gap-1 font-semibold text-green-deep" aria-hidden>
            {cta}
            <Icon name="arrow" className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
          </span>
        </p>
      </div>
    </article>
  );
}
