import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { start_tween, resolve_easing } from '../story/tween'
import { install_raf_stub, uninstall_raf_stub } from './raf_stub'

describe('resolve_easing', () => {
  it('should resolve known easings', () => {
    expect(resolve_easing('linear')(0.5)).toBe(0.5)
    expect(resolve_easing('ease-in')(0.5)).toBeCloseTo(0.125)
    expect(resolve_easing('ease-out')(0.5)).toBeCloseTo(0.875)
    expect(resolve_easing('ease-in-out')(0.25)).toBeCloseTo(0.0625)
  })

  it('should fall back to linear for unknown names', () => {
    expect(resolve_easing('bounce')(0.3)).toBe(0.3)
    expect(resolve_easing(undefined)(0.7)).toBe(0.7)
  })
})

describe('start_tween', () => {
  let raf: ReturnType<typeof install_raf_stub>

  beforeEach(() => {
    raf = install_raf_stub()
  })

  afterEach(() => {
    uninstall_raf_stub()
    vi.restoreAllMocks()
  })

  it('should complete instantly for non-positive durations', () => {
    const updates: number[] = []
    let done_state: boolean | undefined
    const handle = start_tween({
      duration_ms: 0,
      on_update: (e) => updates.push(e),
      on_done: (cancelled) => {
        done_state = cancelled
      },
    })
    expect(updates).toEqual([1])
    expect(done_state).toBe(false)
    expect(raf.pending()).toBe(0)
    handle.cancel()
  })

  it('should interpolate linearly over the duration', () => {
    const updates: number[] = []
    start_tween({ duration_ms: 1000, easing: 'linear', on_update: (e) => updates.push(e), on_done: () => {} })
    raf.step(1000)
    raf.step(1500)
    raf.step(2000)
    expect(updates).toEqual([0, 0.5, 1])
  })

  it('should apply easing to the progress', () => {
    const updates: number[] = []
    start_tween({ duration_ms: 1000, easing: 'ease-in', on_update: (e) => updates.push(e), on_done: () => {} })
    raf.step(1000)
    raf.step(1500)
    expect(updates[1]).toBeCloseTo(0.125)
  })

  it('should cancel pending frames and report cancellation', () => {
    const updates: number[] = []
    let done_state: boolean | undefined
    const handle = start_tween({
      duration_ms: 1000,
      on_update: (e) => updates.push(e),
      on_done: (cancelled) => {
        done_state = cancelled
      },
    })
    raf.step(1000)
    raf.step(1300)
    handle.cancel()
    raf.step(2000)
    expect(updates.length).toBe(2)
    expect(done_state).toBe(true)
    expect(raf.pending()).toBe(0)
  })

  it('should resolve done on natural completion', async () => {
    let finished = false
    const handle = start_tween({ duration_ms: 500, on_update: () => {}, on_done: () => {} })
    void handle.done.then(() => {
      finished = true
    })
    raf.step(1000)
    raf.step(1600)
    await handle.done
    expect(finished).toBe(true)
  })
})
