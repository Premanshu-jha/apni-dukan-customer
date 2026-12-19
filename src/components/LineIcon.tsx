/**
 * The app's outline icons (the top bar, the bottom tab bar, choosing a barber): 22 px, stroke 1.75, in the colour of the text around them
 * (`currentColor`), so the active tab's link colour reaches them. Hidden from screen readers: the label says it.
 */
const PATHS = {
  home: <path d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1h-5v-6h-5v6h-5a1 1 0 0 1-1-1z" />,
  bookings: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </>
  ),
  you: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20.5c.6-3.9 3.7-6.5 7.5-6.5s6.9 2.6 7.5 6.5" />
    </>
  ),
  today: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  salon: (
    <>
      <circle cx="6.5" cy="6.5" r="2.75" />
      <circle cx="6.5" cy="17.5" r="2.75" />
      <path d="M8.6 8.3 20 19M8.6 15.7 20 5" />
    </>
  ),
  counter: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </>
  ),
  bills: <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3" />,
  products: <path d="M3.5 7.5 12 3.5l8.5 4v9l-8.5 4-8.5-4zM3.5 7.5 12 11.5l8.5-4M12 11.5v9" />,
  khata: <path d="M5.5 4.5a1.5 1.5 0 0 1 1.5-1.5h11.5v15H7a1.5 1.5 0 0 0-1.5 1.5zM5.5 19.5A1.5 1.5 0 0 0 7 21h11.5v-3M9.5 7h5M9.5 10h5M12 7c1.8 0 1.8 3 0 3l2.5 3" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  people: (
    <>
      <circle cx="8.5" cy="8.5" r="3.25" />
      <path d="M2.5 19.5c.5-3.5 3-5.5 6-5.5s5.5 2 6 5.5M15.5 5.7a3.25 3.25 0 0 1 0 5.6M17 14.3c2.3.6 4 2.4 4.5 5.2" />
    </>
  ),
  /* The rosette: "Best at" (a star always means rating) */
  best: (
    <>
      <circle cx="12" cy="9" r="5.5" />
      <path d="m8.5 13.5-1.5 7 5-2.5 5 2.5-1.5-7M9.8 9.2l1.5 1.5 2.9-3" />
    </>
  ),
  arrow: <path d="M4 12h15M13 6l6 6-6 6" />,
  bell: <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" />,
} as const

export type LineIconName = keyof typeof PATHS

export function LineIcon({ name, size = 22 }: { name: LineIconName; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[name]}
    </svg>
  )
}
