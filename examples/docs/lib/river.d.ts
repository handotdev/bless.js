export type Scene = "hero" | "sunset" | "blood" | "benchmark" | "react" | "typed" | "ship" | "route"
export const initialTime: number
export const heroScript: string
export function illustration(canvas: HTMLCanvasElement, kind: Scene, light: boolean): (ms: number) => void
export function drawSymbol(
  context: CanvasRenderingContext2D,
  kind: "react" | "typed" | "route" | "ship",
  ms: number,
  x: number,
  y: number,
  progress?: number,
): void
