"use client";

import { WalletButton } from "./WalletButton";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { isAddress, parseEventLogs, parseUnits, zeroAddress } from "viem";
import { useAccount, usePublicClient, useReadContract } from "wagmi";
import { erc20Abi, escrowAbi } from "@/config/abi";
import { deployment, TOKENS } from "@/config/contracts";
import { byteLength, MAX_TEXT_BYTES, money, period } from "@/lib/format";
import { useCopy, useLang } from "@/lib/i18n";
import { CATEGORIES, LEVELS, MAX_SKILLS, MAX_SKILLS_BYTES, parseSkills } from "@/lib/listing";
import { useTx } from "@/lib/useTx";
import { NotDeployed } from "./NotDeployed";
import { Icon } from "./Icon";
import { Button, Field, inputBase, inputCls, TxStatus } from "./ui";

type Row = { description: string; amount: string };

// Labels come from period(); the 10-minute option is marked as a demo.
const DEMO_SECONDS = 600;
const REVIEW_OPTIONS = [DEMO_SECONDS, 86400, 3 * 86400, 7 * 86400, 14 * 86400];

// Counted from the moment the freelancer starts. The contract accepts 5 minutes to 365 days.
const DELIVERY_OPTIONS = [DEMO_SECONDS, 7 * 86400, 14 * 86400, 30 * 86400, 60 * 86400, 90 * 86400, 180 * 86400];

const COPY = {
  en: {
    demo: " (demo)",
    paused: "New deals are paused for now.",
    pausedBody: "Deals that are already running are not affected: their milestones can still be paid, returned or disputed.",
    needAddress: "Enter the freelancer's wallet address.",
    sameWallet: "The freelancer must be a different wallet.",
    needTitle: "Give the deal a title.",
    tooLong: "The description is too long. Shorten it, or link to the full brief instead.",
    needMilestones: "Every milestone needs a description and an amount.",
    notEnough: (symbol: string, have: string) => `Not enough ${symbol}: you have ${have}.`,
    approving: "Approving",
    postingJob: "Posting job",
    creatingDeal: "Creating deal",
    theDeal: "The deal",
    title: "Title",
    titlePlaceholder: "Landing page redesign",
    delivered: "What will be delivered",
    deliveredPlaceholder: "Three page designs and the built site…",
    deliveredHint: "Optional. Scope, links to the brief, anything both sides should agree on.",
    who: "Who does the work",
    directTitle: "I already have a freelancer",
    directBody: "Pay a wallet address you know.",
    openTitle: "Post a job, freelancers apply",
    openBody: "Freelancers send a proposal letter. You pick one.",
    listing: "Category and skills",
    listingNote: "Freelancers search and filter jobs by these.",
    category: "Category",
    level: "Experience level",
    skills: "Skills",
    skillsPlaceholder: "Figma, React, copywriting",
    skillsHint: `Separate with commas. Up to ${MAX_SKILLS}.`,
    tooManySkills: `Use at most ${MAX_SKILLS} skills, and keep them short.`,
    addressLabel: "Freelancer's wallet address",
    addressHint: "Ask the freelancer to send you their address. It starts with 0x.",
    openNote:
      "The job appears under Find work with the budget already locked. Nobody can submit work until you hire them. You can cancel and get everything back until then.",
    milestones: "Milestones",
    rowsOf: (n: number) => `${n} of 20`,
    milestonesNote: "Each milestone is paid separately when you approve it.",
    rowDescription: (n: number) => `Milestone ${n} description`,
    rowAmount: (n: number) => `Milestone ${n} amount`,
    rowRemove: (n: number) => `Remove milestone ${n}`,
    firstPlaceholder: "Wireframes",
    nextPlaceholder: "Next deliverable",
    addMilestone: "Add milestone",
    currency: "Currency",
    usdc: "USDC (US dollar)",
    eurc: "EURC (euro)",
    deliverWithin: "Deliver within",
    reviewWithin: "Review within",
    deliverTerm: "Deliver within.",
    deliverBody:
      "The freelancer has this long, from the moment they start, to submit every milestone. After that you can take back the money for any milestone not yet submitted.",
    reviewTerm: "Review within.",
    reviewBody:
      "Once a milestone is submitted, you have this long to approve it, ask for changes (up to 3 times) or open a dispute. If you do nothing, the freelancer can claim the payment.",
    disagreeTerm: "If you disagree.",
    disagreeBody:
      "Either side can open a dispute and ArcDeal's arbiter decides how the milestone is split. With no decision after 14 days, either side can split it evenly.",
    youWillLock: "You will lock",
    yourBalance: "Your balance",
    connect: "Connect wallet to continue",
    step1: (amount: string) => `Step 1: Allow ${amount}`,
    allowed: "Allowed",
    step2Job: "Step 2: Lock money and post job",
    step2Deal: "Step 2: Lock money and create deal",
    confirmTwice: "Your wallet asks you to confirm twice: once to allow ArcDeal to move the amount, once to lock it.",
  },
  vi: {
    demo: " (demo)",
    paused: "Tạm thời chưa thể tạo deal mới.",
    pausedBody: "Các deal đang chạy không bị ảnh hưởng: các mốc vẫn có thể được thanh toán, hoàn tiền hoặc mở tranh chấp.",
    needAddress: "Nhập địa chỉ ví của freelancer.",
    sameWallet: "Freelancer phải dùng một ví khác ví của bạn.",
    needTitle: "Đặt tiêu đề cho deal.",
    tooLong: "Mô tả quá dài. Hãy rút gọn, hoặc dẫn link tới bản mô tả đầy đủ.",
    needMilestones: "Mốc nào cũng cần có mô tả và số tiền.",
    notEnough: (symbol: string, have: string) => `Không đủ ${symbol}: bạn đang có ${have}.`,
    approving: "Đang cho phép",
    postingJob: "Đang đăng job",
    creatingDeal: "Đang tạo deal",
    theDeal: "Thông tin deal",
    title: "Tiêu đề",
    titlePlaceholder: "Thiết kế lại trang landing",
    delivered: "Sẽ bàn giao những gì",
    deliveredPlaceholder: "Ba bản thiết kế trang và website hoàn chỉnh…",
    deliveredHint: "Không bắt buộc. Phạm vi công việc, link tới yêu cầu, những gì hai bên cần thống nhất.",
    who: "Ai làm việc này",
    directTitle: "Tôi đã có freelancer",
    directBody: "Trả cho một địa chỉ ví bạn đã biết.",
    openTitle: "Đăng job, freelancer ứng tuyển",
    openBody: "Freelancer gửi thư đề xuất. Bạn chọn một người.",
    listing: "Danh mục và kỹ năng",
    listingNote: "Freelancer tìm và lọc job theo các thông tin này.",
    category: "Danh mục",
    level: "Cấp độ kinh nghiệm",
    skills: "Kỹ năng",
    skillsPlaceholder: "Figma, React, viết nội dung",
    skillsHint: `Cách nhau bằng dấu phẩy. Tối đa ${MAX_SKILLS} kỹ năng.`,
    tooManySkills: `Dùng tối đa ${MAX_SKILLS} kỹ năng, và viết ngắn gọn.`,
    addressLabel: "Địa chỉ ví của freelancer",
    addressHint: "Nhờ freelancer gửi địa chỉ ví cho bạn. Địa chỉ bắt đầu bằng 0x.",
    openNote:
      "Job sẽ hiện trong mục Tìm việc, với ngân sách đã được khoá sẵn. Chưa ai nộp được bài cho tới khi bạn thuê họ. Trước lúc đó, bạn có thể huỷ và nhận lại toàn bộ tiền.",
    milestones: "Các mốc",
    rowsOf: (n: number) => `${n} / 20`,
    milestonesNote: "Mỗi mốc được thanh toán riêng khi bạn duyệt.",
    rowDescription: (n: number) => `Mô tả mốc ${n}`,
    rowAmount: (n: number) => `Số tiền mốc ${n}`,
    rowRemove: (n: number) => `Xoá mốc ${n}`,
    firstPlaceholder: "Wireframe",
    nextPlaceholder: "Hạng mục tiếp theo",
    addMilestone: "Thêm mốc",
    currency: "Loại tiền",
    usdc: "USDC (đô la Mỹ)",
    eurc: "EURC (euro)",
    deliverWithin: "Giao trong",
    reviewWithin: "Thời gian duyệt",
    deliverTerm: "Giao trong.",
    deliverBody:
      "Tính từ lúc bắt đầu, freelancer có chừng ấy thời gian để nộp tất cả các mốc. Quá hạn, bạn có thể lấy lại tiền của những mốc chưa được nộp.",
    reviewTerm: "Thời gian duyệt.",
    reviewBody:
      "Khi một mốc được nộp, bạn có chừng ấy thời gian để duyệt, yêu cầu sửa (tối đa 3 lần) hoặc mở tranh chấp. Nếu bạn không làm gì, freelancer có thể nhận khoản thanh toán.",
    disagreeTerm: "Nếu không đồng ý.",
    disagreeBody:
      "Bên nào cũng có thể mở tranh chấp, và trọng tài của ArcDeal sẽ quyết định chia tiền của mốc đó ra sao. Nếu sau 14 ngày chưa có quyết định, bên nào cũng có thể chia đôi.",
    youWillLock: "Số tiền bạn sẽ khoá",
    yourBalance: "Số dư của bạn",
    connect: "Kết nối ví để tiếp tục",
    step1: (amount: string) => `Bước 1: Cho phép ${amount}`,
    allowed: "Đã cho phép",
    step2Job: "Bước 2: Khoá tiền và đăng job",
    step2Deal: "Bước 2: Khoá tiền và tạo deal",
    confirmTwice: "Ví sẽ hỏi bạn xác nhận hai lần: một lần để cho phép ArcDeal chuyển số tiền, một lần để khoá tiền.",
  },
};

function toUnits(v: string, decimals: number) {
  try {
    return v.trim() ? parseUnits(v.trim(), decimals) : 0n;
  } catch {
    return 0n;
  }
}

export function NewDealForm() {
  const router = useRouter();
  const { address, isConnected } = useAccount();
  const publicClient = usePublicClient();
  const tx = useTx();
  const t = useCopy(COPY);
  const { lang } = useLang();
  const optionLabel = (s: number) => `${period(s, lang)}${s === DEMO_SECONDS ? t.demo : ""}`;

  const [tokenIdx, setTokenIdx] = useState(0);
  const [mode, setMode] = useState<"direct" | "open">("direct");
  const [freelancer, setFreelancer] = useState("");
  const [review, setReview] = useState(REVIEW_OPTIONS[2]);
  const [delivery, setDelivery] = useState(DELIVERY_OPTIONS[3]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [rows, setRows] = useState<Row[]>([{ description: "", amount: "" }]);
  const [category, setCategory] = useState(0);
  const [level, setLevel] = useState(1);
  const [skillsText, setSkillsText] = useState("");
  const skills = parseSkills(skillsText);
  const skillsValue = skills.join(", ");

  const token = TOKENS[tokenIdx];
  const amounts = rows.map((r) => toUnits(r.amount, token?.decimals ?? 6));
  const total = amounts.reduce((a, b) => a + b, 0n);

  const balance = useReadContract({
    address: token?.address,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: !!address && !!token },
  });
  const allowance = useReadContract({
    address: token?.address,
    abi: erc20Abi,
    functionName: "allowance",
    args: address && deployment ? [address, deployment.escrow] : undefined,
    query: { enabled: !!address && !!token && !!deployment },
  });
  // The owner can pause new deals in an emergency. Running deals are not affected.
  const paused = useReadContract({
    address: deployment?.escrow,
    abi: escrowAbi,
    functionName: "paused",
    query: { enabled: !!deployment },
  });

  if (!deployment || !token) return <NotDeployed />;

  const isPaused = paused.data === true;
  const problems: string[] = [];
  if (isPaused) problems.push(t.paused);
  if (mode === "open") {
    // No freelancer yet: they apply after the job is posted.
  } else if (!isAddress(freelancer)) problems.push(t.needAddress);
  else if (address && freelancer.toLowerCase() === address.toLowerCase()) problems.push(t.sameWallet);
  if (!title.trim()) problems.push(t.needTitle);
  // The contract counts bytes, so the limit is checked the same way here.
  const descriptionSize = byteLength(description.trim());
  const descriptionTooLong = descriptionSize > MAX_TEXT_BYTES;
  if (descriptionTooLong) problems.push(t.tooLong);
  if (rows.some((r, i) => !r.description.trim() || amounts[i] === 0n)) problems.push(t.needMilestones);
  const skillsTooMany = skills.length > MAX_SKILLS || byteLength(skillsValue) > MAX_SKILLS_BYTES;
  if (skillsTooMany) problems.push(t.tooManySkills);
  if (balance.data !== undefined && total > balance.data) problems.push(t.notEnough(token.symbol, money(balance.data, token.address)));

  const needsApproval = (allowance.data ?? 0n) < total;

  async function approve() {
    await tx.send(t.approving, {
      address: token.address,
      abi: erc20Abi,
      functionName: "approve",
      args: [deployment!.escrow, total],
    });
  }

  const label = mode === "open" ? t.postingJob : t.creatingDeal;

  async function create() {
    const hash = await tx.send(label, {
      address: deployment!.escrow,
      abi: escrowAbi,
      functionName: "createDeal",
      args: [
        (mode === "open" ? zeroAddress : freelancer) as `0x${string}`,
        token.address,
        zeroAddress, // the platform's arbiter
        BigInt(review),
        BigInt(delivery),
        title.trim(),
        description.trim(),
        rows.map((r) => r.description.trim()),
        amounts,
        { category, level, skills: skillsValue },
      ],
    });
    if (!hash) return;
    // Find the new deal id from the DealCreated event.
    if (publicClient) {
      const receipt = await publicClient.getTransactionReceipt({ hash });
      const [ev] = parseEventLogs({ abi: escrowAbi, eventName: "DealCreated", logs: receipt.logs });
      if (ev) return router.push(`/deals/${ev.args.dealId}`);
    }
    router.push("/deals");
  }

  const update = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return (
    <div className="space-y-5">
      {isPaused && (
        <p role="status" className="flex items-start gap-2.5 rounded-md border border-rule-strong bg-tint-2 px-3 py-2.5 text-sm leading-relaxed text-ink-2">
          <Icon name="alert" className="mt-1 h-4 w-4 text-green-deep" />
          <span>
            <strong className="font-semibold text-ink">{t.paused}</strong> {t.pausedBody}
          </span>
        </p>
      )}
      <section className="space-y-4 rounded-md border border-rule bg-sheet p-4 sm:p-5" aria-labelledby="who">
        <h2 id="who" className="font-bold">{t.theDeal}</h2>
        <Field label={t.title}>
          <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t.titlePlaceholder} maxLength={120} />
        </Field>
        <Field label={t.delivered}>
          <textarea
            className={inputCls}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t.deliveredPlaceholder}
            aria-invalid={descriptionTooLong}
          />
          <span className="flex items-start justify-between gap-3 text-xs text-ink-3">
            <span>{t.deliveredHint}</span>
            {descriptionSize > MAX_TEXT_BYTES * 0.8 && (
              <span className={`shrink-0 ${descriptionTooLong ? "font-semibold text-vermilion" : ""}`}>
                <span className="figures">{descriptionSize.toLocaleString("en-US")}</span> / 4,000
              </span>
            )}
          </span>
        </Field>
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-sm font-semibold text-ink">{t.who}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {([
              ["direct", t.directTitle, t.directBody],
              ["open", t.openTitle, t.openBody],
            ] as const).map(([key, title, body]) => (
              <label
                key={key}
                className={`flex cursor-pointer gap-3 rounded-md border px-3 py-2.5 transition-colors duration-150 ${
                  mode === key ? "border-green bg-tint-2" : "border-rule hover:border-rule-strong"
                }`}
              >
                <input type="radio" name="mode" value={key} checked={mode === key} onChange={() => setMode(key)} className="mt-1 accent-[#2e6b57]" />
                <span>
                  <span className="block text-sm font-semibold text-ink">{title}</span>
                  <span className="block text-xs text-ink-2">{body}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {mode === "direct" ? (
          <Field label={t.addressLabel} hint={t.addressHint}>
            <input className={`${inputCls} figures`} value={freelancer} onChange={(e) => setFreelancer(e.target.value.trim())} placeholder="0x…" autoComplete="off" spellCheck={false} />
          </Field>
        ) : (
          <p className="text-xs leading-relaxed text-ink-3">
            {t.openNote}
          </p>
        )}
      </section>

      <section className="space-y-4 rounded-md border border-rule bg-sheet p-4 sm:p-5" aria-labelledby="listing">
        <div className="space-y-0.5">
          <h2 id="listing" className="font-bold">{t.listing}</h2>
          <p className="text-sm text-ink-2">{t.listingNote}</p>
        </div>
        <Field label={t.category}>
          <select className={inputCls} value={category} onChange={(e) => setCategory(Number(e.target.value))}>
            {CATEGORIES.map((c, i) => (
              <option key={c.en} value={i}>{c[lang]}</option>
            ))}
          </select>
        </Field>
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-sm font-semibold text-ink">{t.level}</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {LEVELS.map((l, i) => (
              <label
                key={l.en}
                className={`flex cursor-pointer gap-2.5 rounded-md border px-3 py-2.5 transition-colors duration-150 ${
                  level === i ? "border-green bg-tint-2" : "border-rule hover:border-rule-strong"
                }`}
              >
                <input type="radio" name="level" value={i} checked={level === i} onChange={() => setLevel(i)} className="mt-1 accent-[#2e6b57]" />
                <span>
                  <span className="block text-sm font-semibold text-ink">{l[lang]}</span>
                  <span className="block text-xs text-ink-2">{l.hint[lang]}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <Field label={t.skills} hint={t.skillsHint}>
          <input
            className={inputCls}
            value={skillsText}
            onChange={(e) => setSkillsText(e.target.value)}
            placeholder={t.skillsPlaceholder}
            aria-invalid={skillsTooMany}
            autoComplete="off"
          />
          {skills.length > 0 && (
            <span className="flex flex-wrap gap-1.5 pt-1">
              {skills.map((sk) => (
                <span key={sk} className="rounded-sm border border-rule-strong bg-tint-2 px-2 py-0.5 text-xs font-semibold text-ink-2">
                  {sk}
                </span>
              ))}
            </span>
          )}
        </Field>
      </section>

      <section className="space-y-3 rounded-md border border-rule bg-sheet p-4 sm:p-5" aria-labelledby="ms">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="ms" className="font-bold">{t.milestones}</h2>
          <span className="figures text-xs text-ink-3">{t.rowsOf(rows.length)}</span>
        </div>
        <p className="text-sm text-ink-2">{t.milestonesNote}</p>
        <ol className="space-y-2">
          {rows.map((r, i) => (
            <li key={i} className="flex items-center gap-2">
              <span className="figures w-6 shrink-0 text-sm font-bold text-ink-3">{String(i + 1).padStart(2, "0")}</span>
              <input aria-label={t.rowDescription(i + 1)} className={`${inputBase} min-w-0 flex-1`} value={r.description} onChange={(e) => update(i, { description: e.target.value })} placeholder={i === 0 ? t.firstPlaceholder : t.nextPlaceholder} maxLength={200} />
              <input
                aria-label={t.rowAmount(i + 1)}
                className={`${inputBase} figures w-28 shrink-0 text-right sm:w-36`}
                inputMode="decimal"
                value={r.amount}
                onChange={(e) => update(i, { amount: e.target.value.replace(/[^0-9.]/g, "") })}
                placeholder="0.00"
              />
              <button
                type="button"
                onClick={() => setRows(rows.filter((_, j) => j !== i))}
                disabled={rows.length === 1}
                className="grid h-10 w-8 shrink-0 place-items-center rounded-md text-ink-3 transition-colors hover:bg-vermilion-soft hover:text-vermilion disabled:invisible"
                aria-label={t.rowRemove(i + 1)}
              >
                <Icon name="x" />
              </button>
            </li>
          ))}
        </ol>
        <Button variant="ghost" onClick={() => setRows([...rows, { description: "", amount: "" }])} disabled={rows.length >= 20}>
          <Icon name="plus" /> {t.addMilestone}
        </Button>

        <div className="grid gap-4 border-t border-rule pt-4 sm:grid-cols-3">
          <Field label={t.currency}>
            <select className={inputCls} value={tokenIdx} onChange={(e) => setTokenIdx(Number(e.target.value))}>
              {TOKENS.map((tk, i) => (
                <option key={tk.symbol} value={i}>{tk.symbol === "USDC" ? t.usdc : t.eurc}</option>
              ))}
            </select>
          </Field>
          <Field label={t.deliverWithin}>
            <select className={inputCls} value={delivery} onChange={(e) => setDelivery(Number(e.target.value))}>
              {DELIVERY_OPTIONS.map((s) => (
                <option key={s} value={s}>{optionLabel(s)}</option>
              ))}
            </select>
          </Field>
          <Field label={t.reviewWithin}>
            <select className={inputCls} value={review} onChange={(e) => setReview(Number(e.target.value))}>
              {REVIEW_OPTIONS.map((s) => (
                <option key={s} value={s}>{optionLabel(s)}</option>
              ))}
            </select>
          </Field>
        </div>
        <dl className="space-y-1.5 text-xs leading-relaxed text-ink-2">
          <div>
            <dt className="inline font-semibold text-ink">{t.deliverTerm}</dt>{" "}
            <dd className="inline">{t.deliverBody}</dd>
          </div>
          <div>
            <dt className="inline font-semibold text-ink">{t.reviewTerm}</dt>{" "}
            <dd className="inline">{t.reviewBody}</dd>
          </div>
          <div>
            <dt className="inline font-semibold text-ink">{t.disagreeTerm}</dt>{" "}
            <dd className="inline">{t.disagreeBody}</dd>
          </div>
        </dl>
      </section>

      <section className="guilloche space-y-4 rounded-md border border-green/30 p-4 sm:p-5" aria-labelledby="fund">
        <div className="flex items-end justify-between gap-3 border-b border-ink/25 pb-2">
          <div>
            <h2 id="fund" className="text-xs font-semibold text-green-deep">{t.youWillLock}</h2>
            <p className="text-xs text-ink-2">
              {t.yourBalance} <span className="figures">{balance.data !== undefined ? money(balance.data, token.address) : "—"}</span>
            </p>
          </div>
          <p className="text-right">
            <span className="figures block text-2xl font-bold sm:text-3xl">{money(total, token.address).replace(` ${token.symbol}`, "")}</span>
            <span className="text-xs text-ink-3">{token.symbol}</span>
          </p>
        </div>
        {!isConnected ? (
          <WalletButton label={t.connect} />
        ) : (
          <>
            {problems.length > 0 && (
              <ul className="space-y-1 text-sm text-ink-2">
                {problems.map((p) => (
                  <li key={p} className="flex items-start gap-2">
                    <Icon name="dot" className="mt-0.5 h-4 w-4 text-ink-3" />
                    {p}
                  </li>
                ))}
              </ul>
            )}
            <ol className="flex flex-col gap-2 sm:flex-row">
              <li>
                <Button
                  className="w-full sm:w-auto"
                  variant={needsApproval ? "primary" : "ghost"}
                  onClick={approve}
                  disabled={problems.length > 0 || !needsApproval || total === 0n}
                  busy={tx.pending === t.approving}
                >
                  {needsApproval ? t.step1(money(total, token.address)) : <><Icon name="check" /> {t.allowed}</>}
                </Button>
              </li>
              <li>
                <Button className="w-full sm:w-auto" onClick={create} disabled={problems.length > 0 || needsApproval || total === 0n} busy={tx.pending === label}>
                  {mode === "open" ? t.step2Job : t.step2Deal}
                </Button>
              </li>
            </ol>
            <p className="text-xs text-ink-3">{t.confirmTwice}</p>
            <TxStatus error={tx.error} pending={tx.pending} />
          </>
        )}
      </section>
    </div>
  );
}
