const paths = {
  heart: "M20.3 5.3a5.4 5.4 0 0 0-7.6 0L12 6l-.7-.7a5.4 5.4 0 0 0-7.6 7.6L12 21l8.3-8.1a5.4 5.4 0 0 0 0-7.6Z",
  search: "M17 10.5a6.9 6.9 0 1 1-13.8 0 6.9 6.9 0 0 1 13.8 0Zm-2 5.1 5.9 5.6",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  list: "M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12",
  clear: "m5 5 14 14M5 19 19 5",
  back: "M21 12H3m8-8-8 8 8 8",
  next: "M3 12h18m-8-8 8 8-8 8",
  top: "M12 21V3m-8 8 8-8 8 8"
}

export function Icon({ name, fill = false }: { name: keyof typeof paths, fill?: boolean }) {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true" fill={fill ? "currentColor" : "none"}
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  )
}

export function Mark() {
  return (
    <svg width="44" height="44" viewBox="0 0 48 48" aria-hidden="true" fill="currentColor">
      <circle cx="24" cy="24" r="23" />
      <path stroke="var(--paper)" strokeWidth="1.2" fill="none"
        d="M5.5 23a18.5 18.5 0 0 1 11-16M10 23a14 14 0 0 1 8-12m24.5 14a18.5 18.5 0 0 1-11 16M38 25a14 14 0 0 1-8 12" />
      <circle cx="24" cy="24" r="10" fill="var(--red)" />
      <path fill="var(--paper)" d="M24 16q0 8 8 8-8 0-8 8 0-8-8-8 8 0 8-8" />
    </svg>
  )
}
