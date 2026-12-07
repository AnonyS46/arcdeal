# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Independent freelancers and the international clients who hire them, working across borders. They choose USDC/EURC on Arc instead of an international bank transfer. Most have little crypto experience. The client needs confidence that money is locked and only leaves when work is approved; the freelancer needs proof the money exists before starting, and a way to get paid if the client goes silent. Both check deal status often, frequently from a phone.

## Product Purpose
ArcDeal is a milestone escrow. A client funds the whole deal up front in USDC or EURC; the freelancer accepts, delivers milestone by milestone, and each approved milestone pays out immediately (sub-second finality on Arc). Success: both parties always know where every dollar sits and what the next action is, without understanding blockchains.

## Positioning
Money is visibly locked before work starts, released per milestone, and the freelancer can claim automatically when the review period lapses — enforced by a contract, not a platform's support team. A neutral arbiter can split a disputed milestone by percentage.

## Operating Context
- Roles: client, freelancer, arbiter (default arbiter set at deploy, overridable per deal).
- Deal lifecycle: Open (funded, awaiting acceptance) → Active → Completed, or Cancelled before acceptance.
- Milestone lifecycle: Pending → Submitted → Released / Disputed → Resolved / Refunded; client can request revision (back to Pending).
- Review period per deal (hours/days); after it lapses a submitted milestone can be claimed by the freelancer.
- Platform fee in basis points, locked at deal creation (currently 1%, max 10%).
- Wallet: browser wallet via RainbowKit; local demo uses switchable dev accounts.

## Capabilities and Constraints
- Next.js 16 App Router, Tailwind 4, wagmi 2, RainbowKit 2 (its modal keeps its own styling).
- Tokens: USDC and EURC (6 decimals). Gas is paid in USDC on Arc.
- Routes: `/` (landing, always), `/deals` (your deals), `/jobs` (find work), `/deals/new`, `/deals/[id]`. English and Vietnamese.
- Deliverables are free-text links (e.g. IPFS, Figma, GitHub); no file hosting.

## Brand Commitments
- Name: ArcDeal. Runs on Arc (Circle's stablecoin L1).
- Must not look like a crypto trading/degen product (no neon, purple gradients, glow).
- Must not look like a generic AI template.
- Keep blockchain jargon (hashes, addresses, gas) out of the foreground; show it only where it is needed as proof.
- Must work well on mobile.

## Evidence on Hand
No real customers, testimonials, volumes, or partners exist. Do not invent any. The UI is a working testnet product; demo numbers must be clearly synthetic.

## Product Principles
1. Show where the money is, always: locked, released, refunded, in dispute.
2. One obvious next action per role per moment.
3. Plain language first; on-chain proof one tap away.
4. Fairness is visible: both parties see the same timeline and rules.

## Accessibility & Inclusion
Readable for non-native English speakers; WCAG AA contrast; works at 375px width.
