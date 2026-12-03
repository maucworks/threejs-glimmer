import { vi } from 'vitest'

/**
 * Deterministic requestAnimationFrame stub. Frames only run when stepped
 * with explicit timestamps, so tween tests never depend on real time.
 */
export function install_raf_stub() {
  let next_id = 0
  const queue = new Map<number, FrameRequestCallback>()
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback): number => {
    const id = ++next_id
    queue.set(id, callback)
    return id
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number): void => {
    queue.delete(id)
  })
  return {
    pending: () => queue.size,
    step: (now: number) => {
      const callbacks = [...queue.values()]
      queue.clear()
      for (const callback of callbacks) callback(now)
    },
  }
}

export function uninstall_raf_stub(): void {
  vi.unstubAllGlobals()
}
