import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { TriggerManager } from '../story/trigger_manager'

describe('TriggerManager keyboard shortcuts', () => {
  let manager: TriggerManager

  beforeEach(() => {
    manager = new TriggerManager()
  })

  afterEach(() => {
    manager.dispose()
  })

  const press = (key: string): void => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key }))
  }

  it('should fire the handler on matching keydown', () => {
    const handler = vi.fn()
    manager.register_key('ArrowRight', handler)
    press('ArrowRight')
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('should ignore non-matching keys', () => {
    const handler = vi.fn()
    manager.register_key('ArrowRight', handler)
    press('ArrowLeft')
    press('Enter')
    expect(handler).not.toHaveBeenCalled()
  })

  it('should support multiple handlers on one key', () => {
    const first = vi.fn()
    const second = vi.fn()
    manager.register_key(' ', first)
    manager.register_key(' ', second)
    press(' ')
    expect(first).toHaveBeenCalledTimes(1)
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('should stop firing after unregister_key', () => {
    const handler = vi.fn()
    manager.register_key('Home', handler)
    manager.unregister_key('Home')
    press('Home')
    expect(handler).not.toHaveBeenCalled()
  })

  it('should remove key listeners on dispose', () => {
    const handler = vi.fn()
    manager.register_key('ArrowRight', handler)
    manager.dispose()
    press('ArrowRight')
    expect(handler).not.toHaveBeenCalled()
  })
})
