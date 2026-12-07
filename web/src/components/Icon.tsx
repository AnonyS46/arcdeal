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
  star: "M10 2.75l2.2 4.6 5.05.65-3.7 3.5.95 5-4.5-2.45-4.5 2.45.95-5-3.7-3.5 5.05-.65z",
  bell: "M5 13.5V9a5 5 0 0 1 10 0v4.5l1.5 2h-13zM8.25 17.5a2 2 0 0 0 3.5 0",
  user: "M10 9.5a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5zM3.5 17.5a6.5 6.5 0 0 1 13 0",
  pencil: "M12.5 4.5l3 3L7 16H4v-3z",
} as const;

export type IconName = keyof typeof PATHS;

/**
 * One stroke family for every icon in the app.
 *
 * `className` replaces the default size. The width and height attributes keep an icon at 16px
 * when a caller passes a className without one; any size class still wins over them.
 */
export function Icon({ name, className = "h-4 w-4", filled = false }: { name: IconName; className?: string; filled?: boolean }) {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 20 20"
      fill={filled ? "currentColor" : "none"}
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
