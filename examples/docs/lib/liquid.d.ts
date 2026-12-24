export function createLiquid(
  canvas: HTMLCanvasElement,
): (time: number, light: number, width: number, height: number, compact: boolean) => void
export function iconWater(canvas: HTMLCanvasElement): ReturnType<typeof createMark>
export function gulf(canvas: HTMLCanvasElement, time: number): void
export function createMark(canvas: HTMLCanvasElement): {
  draw(time: number): void
  point(clientX: number, clientY: number): void
  press(keyboard?: boolean): void
  leave(): void
  release(): void
  cancel(): void
  reset(): void
  active(): boolean
}
