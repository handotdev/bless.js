/** Evict public loader data and prevent in-flight results from repopulating it. */
export function invalidate(): void

/** Close a shared resource after the regular server drains, or a static export finishes.
 * Register once when opening the resource. The returned function cancels registration.
 */
export function onShutdown(cleanup: () => void | Promise<void>): () => void
