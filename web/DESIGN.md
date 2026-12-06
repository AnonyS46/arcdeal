# ArcDeal design system: "Payable to Order"

Each deal looks like a bank cheque made out to the freelancer, with the money held in trust. Each milestone is a perforated stub that gets torn off when it is paid. The mode is Operate: scannable, calm, and easy to use on a phone. Brand comes from the security-print details, not from decoration.

## Colour (src/app/globals.css, `@theme inline`)

### Surfaces

| Token | Hex | Use |
|---|---|---|
| paper | #f7f8f5 | page |
| sheet | #ffffff | cards and rows |
| tint | #dce9e2 | cheque ground, skeletons |
| tint-2 | #eef4f0 | cheque ground, skeletons |

### Rules (borders)

| Token | Hex |
|---|---|
| rule | #c9d6cf |
| rule-strong | #9fb3a9 |

### Accents

| Token | Hex | Use |
|---|---|---|
| green | #2e6b57 | primary actions, paid |
| green-deep | #1f4d3e | brand, labels |
| green-soft | #6f9384 | settled by arbiter |
| vermilion | #b8432f | disputes, errors, specimen stamp only |
| vermilion-soft | #f6e4df | disputes, errors, specimen stamp only |

### Text

| Token | Hex |
|---|---|
| ink | #101413 |
| ink-2 | #3e4a45 |
| ink-3 | #5c6863 |

## Type

- Libre Franklin (`font-sans`) for all text.
- Courier Prime (`.figures`, tabular numbers) for money, deal numbers, addresses and block numbers only.
- The amount is written in figures and in words, as on a cheque.

## Signature components (src/components/Cheque.tsx)

### ChequeFace

The deal header has:
- deal number and title, with a status badge
- "Pay to the order of" and "From"
- the boxed amount
- the amount in words
- the TrustBar

Use `specimen` only for the example on the landing page.

### TrustBar

One bar, with each segment sized by its share of the money. The same geometry is used everywhere: on the deal list, the cheque and the dispute split preview.

| State | Look |
|---|---|
| held | fine guilloche |
| review | guilloche with a 2px green border |
| cleared | solid green |
| settled | green-soft |
| disputed | vermilion 45° hatch |
| returned | grey −45° hatch |

### Milestone stubs

- Rows are separated by a dotted `.perforation` line.
- A PAID stamp appears on paid stubs.
- The stamp animates (`stamp-enter`) only when a milestone is paid during the current session.

## Motion

- `stamp-enter`: 320ms blur and scale.
- `bar-fill`: scaleX.
- Easing: ease-out.
- Pressing a button moves it 1px.
- Everything is turned off under `prefers-reduced-motion`.

## Language

Use plain words, not blockchain jargon:

- Status labels: Not started, In review, Paid, In dispute, Settled, Returned.
- Actions:
  - "Approve and pay X"
  - "Claim payment"
  - "Give back to client"
  - "Step 1: Allow X"
  - "Step 2: Lock money and create deal"

## Do not

- No dark crypto gradients, neon, glassmorphism or token iconography.
- No decorative use of vermilion. It means dispute, error or specimen.
- Do not put Courier on prose or labels.
