import { log } from '../utils/log'

export type EasingName = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out'

const EASING_FUNCTIONS: Record<EasingName, (t: number) => number> = {
  linear: (t) => t,
  'ease-in': (t) => t * t * t,
  'ease-out': (t) => 1 - Math.pow(1 - t, 3),
  'ease-in-out': (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
}

/**
 * Resolve an easing name to a function. Unknown names fall back to linear
 * (story JSON stays valid even with a typo).
 */
export function resolve_easing(name: string | undefined): (t: number) => number {
  if (name && name in EASING_FUNCTIONS) return EASING_FUNCTIONS[name as EasingName]
  if (name !== undefined && name !== 'linear') {
    log.warn(`Unknown easing "${name}", falling back to linear`)
  }
  return EASING_FUNCTIONS.linear
}

export interface TweenHandle {
  cancel(): void
  readonly done: Promise<void>
}

export interface TweenOptions {
  duration_ms: number
  easing?: string
  on_update: (eased: number) => void
  on_done?: (cancelled: boolean) => void
}

/**
 * Animate a 0→1 progress value over duration_ms with easing.
 * Non-positive durations complete synchronously; cancel() stops the loop
 * and reports done as cancelled. Uses rAF timestamps (controllable in tests).
 */
export function start_tween(options: TweenOptions): TweenHandle {
  const { duration_ms, on_update, on_done } = options
  const ease = resolve_easing(options.easing)
  let cancelled = false
  let raf_id = 0
  let resolve_done!: () => void
  const done = new Promise<void>((resolve) => {
    resolve_done = resolve
  })

  if (duration_ms <= 0 || typeof requestAnimationFrame === 'undefined') {
    on_update(1)
    resolve_done()
    on_done?.(false)
    return { cancel: () => {}, done }
  }

  let start_time: number | null = null
  const frame = (now: number): void => {
    if (cancelled) return
    if (start_time === null) start_time = now
    const t = Math.min(1, (now - start_time) / Math.max(duration_ms, 1))
    on_update(ease(t))
    if (t >= 1) {
      resolve_done()
      on_done?.(false)
      return
    }
    raf_id = requestAnimationFrame(frame)
  }
  raf_id = requestAnimationFrame(frame)

  return {
    cancel: () => {
      if (cancelled) return
      cancelled = true
      cancelAnimationFrame(raf_id)
      resolve_done()
      on_done?.(true)
    },
    done,
  }
}
