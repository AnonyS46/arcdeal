const PATHS = {
  check: "M4 10.5l3.5 3.5L16 5.5",
  clock: "M10 5.5V10l3 2M10 17.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15z",
  alert: "M10 6.5v4.5M10 13.75v.25M10 2.5l8 14H2l8-14z",
  back: "M12.5 4.5L7 10l5.5 5.5",
  plus: "M10 4.5v11M4.5 10h11",
  x: "M5.5 5.5l9 9M14.5 5.5l-9 9",
  external: "M8 4.5H4.5v11h11V12M11 4.5h4.5V9M15.5 4.5L9 11",
  lock: "M6 9V6.5a4 4 0 0 1 8 0V9M4.5 9h11v8h-11z",
  return: "M8 4.5L4.5 8 8 11.5M4.5 8H12a3.5 3.5 0 0 1 0 7H9",
  dot: "M10 10.01",
  arrow: "M4.5 10h11M11 5.5l4.5 4.5-4.5 4.5",
  search: "M9 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM13.5 13.5l3.5 3.5",
} as const;

export type IconName = keyof typeof PATHS;

/**
 * One stroke family for every icon in the app.
 *
 * `className` replaces the default size. The width and height attributes keep an icon at 16px
 * when a caller passes a className without one; any size class still wins over them.
 */
export function Icon({ name, className = "h-4 w-4" }: { name: IconName; className?: string }) {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={`shrink-0 ${className}`}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
