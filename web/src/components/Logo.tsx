const SHEET =
  "M5.5 4H13.13A0.9 0.9 0 0 1 14.03 4.85A14 14 0 0 0 27.15 17.97A0.9 0.9 0 0 1 28 18.87V26.5A3.5 3.5 0 0 1 24.5 30H5.5A3.5 3.5 0 0 1 2 26.5V7.5A3.5 3.5 0 0 1 5.5 4Z";

// Six holes on an arc that shares its centre with the tear: the next stub, still attached.
const HOLES =
  "M24.07 24.32a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0 -2.5 0ZM18.91 22.94a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0 -2.5 0ZM14.27 20.26a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0 -2.5 0ZM10.49 16.48a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0 -2.5 0ZM7.81 11.85a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0 -2.5 0ZM6.42 6.68a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0 -2.5 0Z";

const STUB = "M16.93 2H26.5A3.5 3.5 0 0 1 30 5.5V15.07A0.9 0.9 0 0 1 29.04 15.97A14 14 0 0 1 16.03 2.96A0.9 0.9 0 0 1 16.93 2Z";

/**
 * The ArcDeal mark: a cheque with one stub torn off along an arc.
 * The stub that has left the sheet is a milestone already paid; the row of holes is the next
 * perforation. The favicon (src/app/icon.svg) is the same drawing without the holes, which
 * turn to noise at 16px.
 */
export function LogoMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path className="fill-green" fillRule="evenodd" d={SHEET + HOLES} />
      <path className="fill-green-deep" d={STUB} />
    </svg>
  );
}
