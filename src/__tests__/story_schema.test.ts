import { describe, it, expect } from 'vitest'
import { StorySlideSchema, TransitionSchema } from '../story/schema'

const base_slide = {
  id: 's1',
  settings: { environment: { type: 'none', transparent: false }, models: [] },
  camera: {
    position: [0, 5, 10] as [number, number, number],
    target: [0, 0, 0] as [number, number, number],
  },
}

describe('Story transition schema', () => {
  it('should accept a per-slide transition override', () => {
    const parsed = StorySlideSchema.parse({
      ...base_slide,
      transition: { duration: 1500, easing: 'ease-in-out' },
    })
    expect(parsed.transition!.duration).toBe(1500)
    expect(parsed.transition!.easing).toBe('ease-in-out')
  })

  it('should leave transition undefined by default (instant cuts)', () => {
    const parsed = StorySlideSchema.parse(base_slide)
    expect(parsed.transition).toBeUndefined()
  })

  it('should reject negative durations', () => {
    expect(() => TransitionSchema.parse({ duration: -100, easing: 'linear' })).toThrow()
  })

  it('should accept an empty transition object with defaults', () => {
    const parsed = TransitionSchema.parse({})
    expect(parsed.duration).toBe(1000)
    expect(parsed.easing).toBe('linear')
  })
})
