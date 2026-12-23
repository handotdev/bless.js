import type { ReactNode } from "react"

const drawings: Record<string, ReactNode> = {
  arrow: <path d="M4 12h16m-7-7 7 7-7 7"/>,
  out: <path d="M6 18 18 6M7 6h11v11"/>,
  back: <path d="M20 12H4m7-7-7 7 7 7"/>,
  down: <path d="M12 4v16m-7-7 7 7 7-7"/>,
  menu: <path d="M3 8h18M3 16h18"/>,
  close: <path d="m5 5 14 14M19 5 5 19"/>,
  copy: <><rect x="8.5" y="8.5" width="12" height="12" rx="2.4"/><path d="M5 15.5H4A1.5 1.5 0 0 1 2.5 14V4A1.5 1.5 0 0 1 4 2.5h10A1.5 1.5 0 0 1 15.5 4v1"/></>,
  tick: <path d="m4 12 5 5L20 6"/>,
  moon: <path d="M20.8 13.6A9 9 0 0 1 10.4 3.2 9 9 0 1 0 20.8 13.6Z"/>,
  sun: <><circle cx="12" cy="12" r="4.3"/><path d="M12 1.5v2m0 17v2m-10.5-10.5h2m17 0h2M4.6 4.6 6 6m12 12 1.4 1.4m0-14.8L18 6M6 18l-1.4 1.4"/></>,
  code: <path d="m7 6-6 6 6 6M17 6l6 6-6 6M14 3l-4 18"/>,
  github: <path fill="currentColor" stroke="none" d="M12 .8C5.65.8.5 5.95.5 12.3c0 5.08 3.3 9.4 7.86 10.92.57.1.79-.25.79-.56v-2.14c-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.02 1.76 2.69 1.25 3.35.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.51-1.46.11-3.05 0 0 .97-.31 3.16 1.18a10.98 10.98 0 0 1 5.76 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.59.23 2.76.12 3.05.74.8 1.18 1.83 1.18 3.09 0 4.42-2.69 5.4-5.25 5.68.41.36.78 1.06.78 2.14v3.15c0 .31.21.67.8.56a11.51 11.51 0 0 0 7.84-10.92C23.5 5.95 18.35.8 12 .8Z"/>,
  download: <path d="M12 2v13m-5-5 5 5 5-5M3 16v3a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3"/>,
  terminal: <path d="m4 5 7 7-7 7m9 0h7"/>,
  bolt: <path d="M14 1 3 14h8l-1 9 11-13h-8l1-9Z"/>,
  layers: <path d="M12 2 1.6 7.5 12 13l10.4-5.5L12 2ZM1.6 12l10.4 5.5L22.4 12M1.6 16.5 12 22l10.4-5.5"/>,
  files: <><rect x="9" y="4" width="12" height="6" rx="1.4"/><rect x="9" y="15" width="12" height="6" rx="1.4"/><path d="M3 2v14a2 2 0 0 0 2 2h4M3 7h6"/></>,
}
export function Icon({ name, size = 18, weight = 1.65 }: {name: string, size?: number, weight?: number}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none"
    stroke="currentColor" strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round">{drawings[name]}</svg>
}
export function Star({size = 32}: {size?: number}) {
  return <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
    <path fill="currentColor" d="M20 0C23 15 25 17 40 20 25 23 23 25 20 40 17 25 15 23 0 20 15 17 17 15 20 0Z"/>
  </svg>
}
