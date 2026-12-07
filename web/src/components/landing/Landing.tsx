"use client";

import Link from "next/link";
import { Icon } from "@/components/Icon";
import { buttonBase, buttonStyles } from "@/components/ui";
import { appChain, explorerAddress } from "@/config/chains";
import { deployment } from "@/config/contracts";
import { useAccount } from "wagmi";
import { useCopy } from "@/lib/i18n";
import { DealFilm } from "./DealFilm";

// What the contract lets each side do, moment by moment. Every line maps to a contract function.
const COPY = {
  en: {
    headline: "Pay for freelance work one milestone at a time.",
    intro:
      "The client locks the full budget before work starts. Each milestone is paid out the moment it is approved, in USDC or EURC. No bank transfers across borders, no waiting days to be paid.",
    create: "Create a deal",
    findWork: "Find work",
    yourDeals: "Your deals",
    sidesTitle: "Neither side has to trust the other first.",
    sidesIntro: "The contract holds the money and follows the same rules for both of you. Here is what each side can do, and when.",
    asClient: "If you are the client",
    asFreelancer: "If you are the freelancer",
    sides: [
      {
        when: "Before work starts",
        client: "You lock the whole budget once. Until the freelancer accepts, you can cancel and every milestone comes back to you.",
        freelancer: "You can see the full budget is locked before you begin. If the deal is not for you, decline and the money returns to the client.",
      },
      {
        when: "When work is delivered",
        client: "Approve to pay the milestone, or send it back with a note asking for changes, up to three times.",
        freelancer: "Submit a link to the work. If the client stays silent past the review period, you claim the milestone yourself.",
      },
      {
        when: "When work is late",
        client: "Every deal sets a delivery deadline. If a milestone is not delivered by then, you can take its money back.",
        freelancer: "You can still deliver after the deadline, until the client takes the money back. A request for changes always leaves you time to redo the work.",
      },
      {
        when: "When you disagree",
        client: "Open a dispute on a milestone until its review period ends. The arbiter decides how it is split. With no decision in 14 days, either side can split it evenly.",
        freelancer: "Open a dispute on any unpaid milestone, under the same 14-day rule. Or, if you cannot finish a milestone, hand its money back to the client.",
      },
    ],
    whereTitle: "The money sits in a public contract, not with ArcDeal.",
    whereBody: (chain: string) =>
      `Every lock, payout and split is a transaction on ${chain}. Anyone can check where a deal's money is, at any time.`,
    escrow: "Escrow contract",
    viewOn: (explorer: string) => `View on ${explorer}`,
    paidIn: "Paid in",
    tokens: "USDC or EURC",
    startTitle: "Write the first cheque.",
    startBody: "Set the milestones, lock the budget, and share the deal. Or browse open jobs and send a proposal.",
  },
  vi: {
    headline: "Trả tiền freelance theo từng mốc.",
    intro:
      "Khách hàng khoá toàn bộ ngân sách trước khi bắt đầu. Mốc nào được duyệt là được trả ngay, bằng USDC hoặc EURC. Không chuyển khoản quốc tế, không chờ nhiều ngày mới nhận được tiền.",
    create: "Tạo deal",
    findWork: "Tìm việc",
    yourDeals: "Deal của tôi",
    sidesTitle: "Không bên nào phải tin bên kia trước.",
    sidesIntro: "Hợp đồng giữ tiền và áp dụng cùng một luật cho cả hai. Đây là điều mỗi bên được làm, và khi nào.",
    asClient: "Nếu bạn là khách hàng",
    asFreelancer: "Nếu bạn là freelancer",
    sides: [
      {
        when: "Trước khi bắt đầu",
        client: "Bạn khoá toàn bộ ngân sách một lần. Trước khi freelancer nhận deal, bạn có thể huỷ và lấy lại tiền của mọi mốc.",
        freelancer: "Bạn thấy toàn bộ ngân sách đã được khoá trước khi bắt tay vào làm. Deal không hợp thì từ chối, tiền về lại khách hàng.",
      },
      {
        when: "Khi giao bài",
        client: "Duyệt để trả mốc, hoặc gửi lại kèm ghi chú yêu cầu sửa, tối đa ba lần.",
        freelancer: "Nộp link sản phẩm. Nếu khách hàng im lặng quá thời gian duyệt, bạn tự nhận tiền của mốc đó.",
      },
      {
        when: "Khi trễ hạn",
        client: "Mỗi deal đều có hạn giao. Mốc nào chưa được giao đúng hạn, bạn có thể lấy lại tiền của mốc đó.",
        freelancer: "Bạn vẫn có thể giao sau hạn, cho đến khi khách hàng lấy lại tiền. Mỗi lần bị yêu cầu sửa, bạn luôn có thêm thời gian làm lại.",
      },
      {
        when: "Khi bất đồng",
        client: "Mở tranh chấp cho một mốc trước khi hết thời gian duyệt. Trọng tài quyết định cách chia. Sau 14 ngày chưa có quyết định, bên nào cũng có thể chia đôi.",
        freelancer: "Mở tranh chấp cho bất kỳ mốc nào chưa được trả, cùng quy tắc 14 ngày. Hoặc nếu không thể hoàn thành một mốc, hãy trả tiền mốc đó lại cho khách hàng.",
      },
    ],
    whereTitle: "Tiền nằm trong hợp đồng công khai, không nằm ở ArcDeal.",
    whereBody: (chain: string) =>
      `Mọi lần khoá, trả và chia tiền đều là một giao dịch trên ${chain}. Ai cũng có thể kiểm tra tiền của một deal đang ở đâu, bất cứ lúc nào.`,
    escrow: "Hợp đồng ký quỹ",
    viewOn: (explorer: string) => `Xem trên ${explorer}`,
    paidIn: "Thanh toán bằng",
    tokens: "USDC hoặc EURC",
    startTitle: "Viết tấm séc đầu tiên.",
    startBody: "Đặt các mốc, khoá ngân sách và chia sẻ deal. Hoặc xem các job đang mở và gửi đề xuất.",
  },
};

export function Landing() {
  const explorer = deployment ? explorerAddress(deployment.escrow) : undefined;
  const t = useCopy(COPY);
  const { isConnected } = useAccount();

  return (
    <div className="space-y-20 lg:space-y-28">
      <div>
        <section className="lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-end lg:gap-x-12">
          <h1 className="text-[2.25rem] leading-[1.06] font-bold tracking-[-0.03em] text-balance sm:text-5xl lg:text-[3.25rem]">
            {t.headline}
          </h1>
          <div className="mt-4 lg:mt-0">
            <p className="max-w-[52ch] leading-relaxed text-ink-2">{t.intro}</p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link href="/deals/new" className={`${buttonBase} ${buttonStyles.primary}`}>
                {t.create}
              </Link>
              <Link href="/jobs" className={`${buttonBase} ${buttonStyles.ghost}`}>
                {t.findWork}
              </Link>
              {/* Back to work for a returning user; the landing page stays the front door. */}
              {isConnected && (
                <Link href="/deals" className="inline-flex min-h-10 items-center gap-1 px-1 text-sm font-semibold text-green-deep underline decoration-green/40 underline-offset-4 hover:decoration-green">
                  {t.yourDeals} <Icon name="arrow" className="h-4 w-4" />
                </Link>
              )}
            </div>
          </div>
        </section>

        <DealFilm className="mt-4 lg:mt-2" />
      </div>

      <section aria-labelledby="sides">
        <h2 id="sides" className="max-w-[22ch] text-2xl font-bold tracking-tight text-balance sm:text-3xl">
          {t.sidesTitle}
        </h2>
        <p className="mt-3 max-w-[60ch] leading-relaxed text-ink-2">
          {t.sidesIntro}
        </p>
        <div className="mt-8 border-t border-rule-strong">
          <div className="hidden grid-cols-[11rem_1fr_1fr] gap-x-8 border-b border-rule py-3 text-sm font-semibold text-green-deep sm:grid" aria-hidden>
            <span />
            <span>{t.asClient}</span>
            <span>{t.asFreelancer}</span>
          </div>
          {t.sides.map((row) => (
            <div key={row.when} className="grid gap-x-8 gap-y-3 border-b border-rule py-6 sm:grid-cols-[11rem_1fr_1fr]">
              <h3 className="font-semibold">{row.when}</h3>
              <p className="leading-relaxed text-ink-2">
                <span className="mb-0.5 block text-sm font-semibold text-green-deep sm:sr-only">{t.asClient}</span>
                {row.client}
              </p>
              <p className="leading-relaxed text-ink-2">
                <span className="mb-0.5 block text-sm font-semibold text-green-deep sm:sr-only">{t.asFreelancer}</span>
                {row.freelancer}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="where" className="grid gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]">
        <div>
          <h2 id="where" className="max-w-[18ch] text-2xl font-bold tracking-tight text-balance sm:text-3xl">
            {t.whereTitle}
          </h2>
          <p className="mt-3 max-w-[52ch] leading-relaxed text-ink-2">{t.whereBody(appChain.name)}</p>
        </div>
        {deployment && (
          <dl className="self-end border-t border-rule-strong">
            <div className="flex items-start gap-3 border-b border-rule py-4">
              <Icon name="lock" className="mt-1 h-4 w-4 shrink-0 text-green" />
              <div className="min-w-0">
                <dt className="text-sm text-ink-3">{t.escrow}</dt>
                <dd className="figures mt-0.5 text-sm break-all">{deployment.escrow}</dd>
                {explorer && (
                  <a href={explorer} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-green-deep underline">
                    {t.viewOn(appChain.blockExplorers?.default.name ?? "")}
                    <Icon name="external" className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>
            <div className="border-b border-rule py-4 pl-7">
              <dt className="text-sm text-ink-3">{t.paidIn}</dt>
              <dd className="mt-0.5 font-semibold">{t.tokens}</dd>
            </div>
          </dl>
        )}
      </section>

      <section aria-labelledby="start" className="border-y border-rule-strong py-12 sm:py-16">
        <h2 id="start" className="max-w-[16ch] text-3xl leading-[1.08] font-bold tracking-[-0.02em] text-balance sm:text-5xl">
          {t.startTitle}
        </h2>
        <p className="mt-4 max-w-[52ch] leading-relaxed text-ink-2 sm:text-lg">
          {t.startBody}
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Link href="/deals/new" className={`${buttonBase} ${buttonStyles.primary}`}>
            {t.create}
          </Link>
          <Link href="/jobs" className={`${buttonBase} ${buttonStyles.ghost}`}>
            {t.findWork}
          </Link>
        </div>
      </section>
    </div>
  );
}
