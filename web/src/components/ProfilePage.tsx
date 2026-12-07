"use client";

import Link from "next/link";
import { useState } from "react";
import { getAddress, isAddress } from "viem";
import { useAccount, useReadContract, useReadContracts } from "wagmi";
import { escrowAbi, profilesAbi, reviewsAbi } from "@/config/abi";
import { deployment, TOKENS } from "@/config/contracts";
import { explorerAddress } from "@/config/chains";
import { byteLength, dealNo, DealStatus, figure, sameAddr, short } from "@/lib/format";
import { useCopy, useLang } from "@/lib/i18n";
import { contactHref, PROFILE_LIMITS, PROFILES, REVIEWS, splitList, useProfile, type Profile, type Review } from "@/lib/social";
import { useTx } from "@/lib/useTx";
import { Icon } from "./Icon";
import { NotDeployed } from "./NotDeployed";
import { PersonLink, RatingLine, Stars } from "./Person";
import { Button, Card, Field, inputCls, TxStatus } from "./ui";

const COPY = {
  en: {
    badAddress: (a: string) => `“${a}” is not a wallet address.`,
    badAddressHint: "A profile link ends in a wallet address that starts with 0x and has 40 more characters.",
    you: "You",
    noProfile: "No profile yet",
    noProfileOther: "This wallet has not written a profile. Its work history below still comes straight from the escrow contract.",
    noProfileMine: "Add a name, what you do and how to reach you. Clients see it next to your proposals.",
    create: "Create your profile",
    edit: "Edit profile",
    contact: "Contact",
    explorer: "View on explorer",
    about: "About",
    skills: "Skills",
    record: "Work record",
    recordNote: "Counted from ArcDeal's escrow contract. Nobody can edit these numbers, including this wallet.",
    asFreelancer: "As a freelancer",
    asClient: "As a client",
    done: "Jobs done",
    inProgress: "In progress",
    earned: "Earned, after fees",
    posted: "Deals posted",
    paidOut: "Paid out",
    nothing: "—",
    reviews: "Reviews",
    reviewsNote: "Only the other person in a finished deal can leave one, once.",
    noReviews: "No reviews yet. A review appears here after a deal ends and the other side rates it.",
    from: "From",
    onDeal: "on",
    form: {
      title: "Your profile",
      note: "Stored on Arc under your wallet, readable by anyone. Saving costs a small network fee.",
      name: "Name",
      nameHint: "Your name or your studio's.",
      headline: "Headline",
      headlineHint: "One line on what you do, e.g. “Webflow designer for small shops”.",
      skills: "Skills",
      skillsHint: "Separate with commas.",
      contact: "Contact",
      contactHint: "A Telegram handle, an email or a link. Leave empty to be reached through proposals only.",
      bio: "About",
      bioHint: "Experience, past work, how you like to work.",
      save: "Save profile",
      saving: "Saving profile",
      cancel: "Cancel",
      tooLong: (field: string, n: number) => `${field} is too long: keep it under ${n} bytes (accented letters count as two or three).`,
      nameRequired: "Add a name.",
    },
    loading: "Loading profile",
  },
  vi: {
    badAddress: (a: string) => `“${a}” không phải địa chỉ ví.`,
    badAddressHint: "Link hồ sơ kết thúc bằng một địa chỉ ví bắt đầu bằng 0x và có thêm 40 ký tự.",
    you: "Bạn",
    noProfile: "Chưa có hồ sơ",
    noProfileOther: "Ví này chưa viết hồ sơ. Lịch sử làm việc bên dưới vẫn lấy thẳng từ hợp đồng ký quỹ.",
    noProfileMine: "Thêm tên, việc bạn làm và cách liên hệ. Khách hàng sẽ thấy nó cạnh đề xuất của bạn.",
    create: "Tạo hồ sơ",
    edit: "Sửa hồ sơ",
    contact: "Liên hệ",
    explorer: "Xem trên explorer",
    about: "Giới thiệu",
    skills: "Kỹ năng",
    record: "Lịch sử làm việc",
    recordNote: "Đếm từ hợp đồng ký quỹ của ArcDeal. Không ai sửa được các con số này, kể cả chủ ví.",
    asFreelancer: "Khi làm freelancer",
    asClient: "Khi làm khách hàng",
    done: "Job đã xong",
    inProgress: "Đang làm",
    earned: "Đã nhận, sau phí",
    posted: "Deal đã đăng",
    paidOut: "Đã trả",
    nothing: "—",
    reviews: "Đánh giá",
    reviewsNote: "Chỉ người còn lại trong một deal đã xong mới đánh giá được, và chỉ một lần.",
    noReviews: "Chưa có đánh giá. Đánh giá hiện ở đây sau khi một deal kết thúc và bên kia chấm điểm.",
    from: "Từ",
    onDeal: "cho",
    form: {
      title: "Hồ sơ của bạn",
      note: "Lưu trên Arc theo ví của bạn, ai cũng đọc được. Lưu sẽ tốn một khoản phí mạng nhỏ.",
      name: "Tên",
      nameHint: "Tên bạn hoặc tên studio.",
      headline: "Tiêu đề",
      headlineHint: "Một dòng về việc bạn làm, ví dụ “Thiết kế Webflow cho cửa hàng nhỏ”.",
      skills: "Kỹ năng",
      skillsHint: "Cách nhau bằng dấu phẩy.",
      contact: "Liên hệ",
      contactHint: "Telegram, email hoặc một đường link. Để trống nếu chỉ muốn liên hệ qua đề xuất.",
      bio: "Giới thiệu",
      bioHint: "Kinh nghiệm, việc đã làm, cách bạn thích làm việc.",
      save: "Lưu hồ sơ",
      saving: "Đang lưu hồ sơ",
      cancel: "Huỷ",
      tooLong: (field: string, n: number) => `${field} quá dài: giữ dưới ${n} byte (chữ có dấu tính là hai hoặc ba).`,
      nameRequired: "Thêm tên.",
    },
    loading: "Đang tải hồ sơ",
  },
};

type Copy = (typeof COPY)["en"];
type DealLite = { client: string; freelancer: string; token: string; feeBps: number; status: number; releasedAmount: bigint };

export function ProfilePage({ address: raw }: { address: string }) {
  const t = useCopy(COPY);
  if (!deployment) return <NotDeployed />;
  if (!isAddress(raw))
    return (
      <Card>
        <p className="font-semibold">{t.badAddress(raw)}</p>
        <p className="mt-1 text-sm text-ink-2">{t.badAddressHint}</p>
      </Card>
    );
  return <Body address={getAddress(raw)} />;
}

function Body({ address }: { address: `0x${string}` }) {
  const t = useCopy(COPY);
  const { address: me } = useAccount();
  const mine = sameAddr(me, address);
  const { profile, isLoading } = useProfile(address);
  const [editing, setEditing] = useState(false);
  const link = explorerAddress(address);

  if (isLoading)
    return (
      <div className="space-y-6" aria-busy aria-label={t.loading}>
        <div className="h-40 animate-pulse rounded-md bg-tint" />
        <div className="h-32 animate-pulse rounded-md bg-tint-2" />
      </div>
    );

  const contact = profile?.contact.trim();
  const href = contact ? contactHref(contact) : undefined;
  const skills = profile ? splitList(profile.skills) : [];

  return (
    <div className="space-y-8">
      <header className="space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1.5">
            <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">
              {profile ? profile.name : <span className="figures text-2xl sm:text-3xl">{short(address)}</span>}
              {mine && <span className="ml-3 align-middle text-xs font-semibold text-green-deep">{t.you}</span>}
            </h1>
            {profile?.headline && <p className="text-lg text-ink-2">{profile.headline}</p>}
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className="figures break-all text-ink-3">{address}</span>
              {link && (
                <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-ink-3 underline hover:text-ink">
                  {t.explorer} <Icon name="external" className="h-3.5 w-3.5" />
                </a>
              )}
            </p>
            {REVIEWS && <RatingLine address={address} />}
          </div>
          {mine && PROFILES && !editing && (
            <Button variant={profile ? "ghost" : "primary"} onClick={() => setEditing(true)} className="shrink-0">
              <Icon name={profile ? "pencil" : "plus"} /> {profile ? t.edit : t.create}
            </Button>
          )}
        </div>

        {contact && (
          <p className="text-sm">
            <span className="font-semibold text-ink">{t.contact}: </span>
            {href ? (
              <a href={href} target="_blank" rel="noreferrer" className="text-green-deep underline underline-offset-2 hover:text-ink">{contact}</a>
            ) : (
              <span className="text-ink-2">{contact}</span>
            )}
          </p>
        )}
      </header>

      {editing && <ProfileForm initial={profile} onDone={() => setEditing(false)} />}

      {!profile && !editing && (
        <div className="space-y-1 rounded-md border border-dashed border-rule-strong bg-sheet px-5 py-5">
          <p className="text-sm font-semibold text-ink">{t.noProfile}</p>
          <p className="max-w-prose text-sm text-ink-2">{mine ? t.noProfileMine : t.noProfileOther}</p>
        </div>
      )}

      {profile && (skills.length > 0 || profile.bio) && (
        <section className="grid gap-6 md:grid-cols-[1fr_16rem]">
          {profile.bio ? (
            <div className="space-y-2">
              <h2 className="text-lg font-bold tracking-tight">{t.about}</h2>
              <p className="max-w-[70ch] whitespace-pre-wrap text-sm leading-relaxed text-ink-2">{profile.bio}</p>
            </div>
          ) : <div />}
          {skills.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-lg font-bold tracking-tight">{t.skills}</h2>
              <ul className="flex flex-wrap gap-1.5">
                {skills.map((s) => (
                  <li key={s} className="rounded-sm border border-rule-strong bg-sheet px-2 py-0.5 text-xs font-semibold text-ink-2">{s}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <WorkRecord address={address} t={t} />
      {REVIEWS && <ReviewsReceived address={address} t={t} />}
    </div>
  );
}

type Totals = { tk: (typeof TOKENS)[number]; total: bigint }[];

function Money({ rows }: { rows: Totals }) {
  if (rows.length === 0) return <span className="figures text-2xl font-bold text-ink-3">0.00</span>;
  return (
    <span className="flex flex-col">
      {rows.map(({ tk, total }) => (
        <span key={tk.symbol} className="whitespace-nowrap">
          <span className="figures text-2xl font-bold text-ink">{figure(total, tk.address)}</span>{" "}
          <span className="text-xs font-semibold text-ink-3">{tk.symbol}</span>
        </span>
      ))}
    </span>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <dt className="text-xs font-semibold text-ink-3">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Count({ n }: { n: number }) {
  return <span className={`figures text-2xl font-bold ${n ? "text-ink" : "text-ink-3"}`}>{n}</span>;
}

function WorkRecord({ address, t }: { address: `0x${string}`; t: Copy }) {
  const base = { address: deployment!.escrow, abi: escrowAbi, args: [address] } as const;
  const ids = useReadContracts({
    contracts: [
      { ...base, functionName: "getFreelancerDeals" },
      { ...base, functionName: "getClientDeals" },
    ],
  });
  const asFreelancer = (ids.data?.[0]?.result as readonly bigint[] | undefined) ?? [];
  const asClient = (ids.data?.[1]?.result as readonly bigint[] | undefined) ?? [];
  const all = [...new Set([...asFreelancer, ...asClient])];
  const deals = useReadContracts({
    contracts: all.map((id) => ({ address: deployment!.escrow, abi: escrowAbi, functionName: "getDeal", args: [id] }) as const),
    query: { enabled: all.length > 0 },
  });
  const list = (deals.data ?? []).map((r) => r.result as DealLite | undefined).filter((d): d is DealLite => !!d);

  const worked = list.filter((d) => sameAddr(d.freelancer, address));
  const hired = list.filter((d) => sameAddr(d.client, address));
  const done = worked.filter((d) => d.status === DealStatus.Completed).length;
  const active = worked.filter((d) => d.status === DealStatus.Active).length;
  const BPS = 10_000n;
  const sumBy = (rows: DealLite[], amount: (d: DealLite) => bigint): Totals =>
    TOKENS.map((tk) => ({ tk, total: rows.filter((d) => sameAddr(d.token, tk.address)).reduce((s, d) => s + amount(d), 0n) })).filter((x) => x.total > 0n);
  const earned = sumBy(worked, (d) => (d.releasedAmount * (BPS - BigInt(d.feeBps))) / BPS);
  const paid = sumBy(hired, (d) => d.releasedAmount);
  const posted = hired.filter((d) => d.status !== DealStatus.Cancelled).length;

  return (
    <section className="space-y-3" aria-labelledby="record-heading">
      <div className="space-y-1">
        <h2 id="record-heading" className="text-lg font-bold tracking-tight">{t.record}</h2>
        <p className="text-xs text-ink-3">{t.recordNote}</p>
      </div>
      <div className="grid gap-px overflow-hidden rounded-md border border-rule bg-rule md:grid-cols-2" aria-busy={ids.isLoading || deals.isLoading}>
        <div className="space-y-3 bg-sheet p-5">
          <h3 className="text-sm font-semibold text-green-deep">{t.asFreelancer}</h3>
          <dl className="grid grid-cols-3 gap-4">
            <Stat label={t.done}><Count n={done} /></Stat>
            <Stat label={t.inProgress}><Count n={active} /></Stat>
            <Stat label={t.earned}><Money rows={earned} /></Stat>
          </dl>
        </div>
        <div className="space-y-3 bg-sheet p-5">
          <h3 className="text-sm font-semibold text-green-deep">{t.asClient}</h3>
          <dl className="grid grid-cols-3 gap-4">
            <Stat label={t.posted}><Count n={posted} /></Stat>
            <div />
            <Stat label={t.paidOut}><Money rows={paid} /></Stat>
          </dl>
        </div>
      </div>
    </section>
  );
}

function ReviewsReceived({ address, t }: { address: `0x${string}`; t: Copy }) {
  const { lang } = useLang();
  const q = useReadContract({ address: REVIEWS, abi: reviewsAbi, functionName: "getReviewsFor", args: [address] });
  const list = [...((q.data as readonly Review[] | undefined) ?? [])].reverse();
  return (
    <section className="space-y-3" aria-labelledby="reviews-heading">
      <div className="space-y-1">
        <h2 id="reviews-heading" className="text-lg font-bold tracking-tight">
          {t.reviews} {list.length > 0 && <span className="figures text-base text-ink-3">({list.length})</span>}
        </h2>
        <p className="text-xs text-ink-3">{t.reviewsNote}</p>
      </div>
      {list.length === 0 ? (
        <p className="rounded-md border border-dashed border-rule-strong bg-sheet px-5 py-5 text-sm text-ink-2">{t.noReviews}</p>
      ) : (
        <ol className="overflow-hidden rounded-md border border-rule bg-sheet">
          {list.map((r, k) => (
            <li key={`${r.dealId}-${r.reviewer}`}>
              {k > 0 && <div className="perforation mx-4" aria-hidden />}
              <ReviewItem review={r} lang={lang} from={t.from} onDeal={t.onDeal} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function ReviewItem({ review: r, lang, from, onDeal }: { review: Review; lang: "en" | "vi"; from: string; onDeal?: string }) {
  const date = new Date(Number(r.createdAt) * 1000).toLocaleDateString(lang === "vi" ? "vi-VN" : "en-US", { day: "numeric", month: "short", year: "numeric" });
  return (
    <article className="space-y-2 px-4 py-4 sm:px-5">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Stars value={r.rating} />
        <span className="text-xs text-ink-3">{date}</span>
      </header>
      {r.comment && <p className="max-w-[70ch] whitespace-pre-wrap text-sm leading-relaxed text-ink">{r.comment}</p>}
      <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-ink-3">
        {from} <PersonLink address={r.reviewer} />
        {onDeal && (
          <>
            {onDeal}
            <Link href={`/deals/${r.dealId}`} className="underline underline-offset-2 hover:text-ink">
              No. <span className="figures">{dealNo(r.dealId)}</span>
            </Link>
          </>
        )}
      </p>
    </article>
  );
}

function ProfileForm({ initial, onDone }: { initial?: Profile; onDone: () => void }) {
  const t = useCopy(COPY).form;
  const tx = useTx();
  const [v, setV] = useState({
    name: initial?.name ?? "",
    headline: initial?.headline ?? "",
    skills: initial?.skills ?? "",
    contact: initial?.contact ?? "",
    bio: initial?.bio ?? "",
  });
  const [shown, setShown] = useState(false);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });

  const labels = { name: t.name, headline: t.headline, skills: t.skills, contact: t.contact, bio: t.bio };
  const problems: string[] = [];
  if (!v.name.trim()) problems.push(t.nameRequired);
  for (const k of Object.keys(labels) as (keyof typeof labels)[]) {
    if (byteLength(v[k].trim()) > PROFILE_LIMITS[k]) problems.push(t.tooLong(labels[k], PROFILE_LIMITS[k]));
  }
  const over = (k: keyof typeof labels) => byteLength(v[k].trim()) > PROFILE_LIMITS[k];

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setShown(true);
    if (problems.length) return;
    const skills = splitList(v.skills).join(", ");
    const hash = await tx.send(
      t.saving,
      { address: PROFILES!, abi: profilesAbi, functionName: "setProfile", args: [v.name.trim(), v.headline.trim(), v.bio.trim(), skills, v.contact.trim()] },
      { askFirst: true },
    );
    if (hash) onDone();
  }

  return (
    <form onSubmit={save} className="space-y-5 rounded-md border border-rule bg-sheet p-5" noValidate>
      <div className="space-y-1">
        <h2 className="text-lg font-bold tracking-tight">{t.title}</h2>
        <p className="text-sm text-ink-2">{t.note}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.name} hint={t.nameHint}>
          <input className={inputCls} value={v.name} onChange={set("name")} autoComplete="name" aria-invalid={shown && (!v.name.trim() || over("name"))} />
        </Field>
        <Field label={t.headline} hint={t.headlineHint}>
          <input className={inputCls} value={v.headline} onChange={set("headline")} aria-invalid={over("headline")} />
        </Field>
        <Field label={t.skills} hint={t.skillsHint}>
          <input className={inputCls} value={v.skills} onChange={set("skills")} placeholder="Figma, Webflow, React" aria-invalid={over("skills")} />
        </Field>
        <Field label={t.contact} hint={t.contactHint}>
          <input className={inputCls} value={v.contact} onChange={set("contact")} placeholder="t.me/yourname" aria-invalid={over("contact")} />
        </Field>
      </div>
      <Field label={t.bio} hint={t.bioHint}>
        <textarea className={`${inputCls} min-h-32`} value={v.bio} onChange={set("bio")} aria-invalid={over("bio")} />
      </Field>
      {shown && problems.length > 0 && (
        <ul className="space-y-1 rounded-md border border-vermilion/40 bg-vermilion-soft px-3 py-2 text-sm text-vermilion" role="alert">
          {problems.map((p) => <li key={p}>{p}</li>)}
        </ul>
      )}
      <TxStatus error={tx.error} pending={tx.pending} hash={null} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" busy={tx.pending === t.saving}>{t.save}</Button>
        <Button type="button" variant="ghost" onClick={onDone} disabled={!!tx.pending}>{t.cancel}</Button>
      </div>
    </form>
  );
}
