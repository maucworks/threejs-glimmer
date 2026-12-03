import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { SlideTransitionManager } from '../story/slide_transition_manager'
import type { StorySlideType } from '../story/schema'
import * as THREE from 'three'

describe('SlideTransitionManager', () => {
  let camera: THREE.PerspectiveCamera
  let controls: { target: THREE.Vector3; update: () => void }
  let manager: SlideTransitionManager

  beforeEach(() => {
    camera = new THREE.PerspectiveCamera(75, 800 / 600, 0.1, 1000)
    controls = {
      target: new THREE.Vector3(0, 0, 0),
      update: vi.fn(),
    }
    manager = new SlideTransitionManager(camera, controls)
  })

  describe('initialization', () => {
    it('should create instance with camera and controls', () => {
      expect(manager).toBeInstanceOf(SlideTransitionManager)
      expect(manager).toBeInstanceOf(EventTarget)
    })
  })

  describe('set_camera', () => {
    it('should set camera position from slide config', () => {
      const slide_camera = {
        position: [10, 5, 15] as [number, number, number],
        target: [0, 0, 0] as [number, number, number],
      }

      manager.set_camera(slide_camera)

      expect(camera.position.x).toBe(10)
      expect(camera.position.y).toBe(5)
      expect(camera.position.z).toBe(15)
    })

    it('should set camera target from slide config', () => {
      const slide_camera = {
        position: [0, 0, 0] as [number, number, number],
        target: [5, 10, 15] as [number, number, number],
      }

      manager.set_camera(slide_camera)

      expect(controls.target.x).toBe(5)
      expect(controls.target.y).toBe(10)
      expect(controls.target.z).toBe(15)
    })

    it('should update controls after setting camera', () => {
      const slide_camera = {
        position: [1, 2, 3] as [number, number, number],
        target: [4, 5, 6] as [number, number, number],
      }

      manager.set_camera(slide_camera)

      expect(controls.update).toHaveBeenCalled()
    })

    it('should handle negative coordinates', () => {
      const slide_camera = {
        position: [-10, -5, -15] as [number, number, number],
        target: [-1, -2, -3] as [number, number, number],
      }

      manager.set_camera(slide_camera)

      expect(camera.position.x).toBe(-10)
      expect(camera.position.y).toBe(-5)
      expect(camera.position.z).toBe(-15)
      expect(controls.target.x).toBe(-1)
      expect(controls.target.y).toBe(-2)
      expect(controls.target.z).toBe(-3)
    })

    it('should handle zero coordinates', () => {
      const slide_camera = {
        position: [0, 0, 0] as [number, number, number],
        target: [0, 0, 0] as [number, number, number],
      }

      manager.set_camera(slide_camera)

      expect(camera.position.x).toBe(0)
      expect(camera.position.y).toBe(0)
      expect(camera.position.z).toBe(0)
      expect(controls.target.x).toBe(0)
      expect(controls.target.y).toBe(0)
      expect(controls.target.z).toBe(0)
    })
  })

  describe('transition_to_slide', () => {
    const create_test_slide = (overrides?: Partial<StorySlideType>): StorySlideType => ({
      id: 'test-slide',
      settings: { environment: { type: 'none', transparent: false }, models: [] },
      camera: {
        position: [0, 5, 10],
        target: [0, 0, 0],
      },
      ...overrides,
    })

    it('should set camera to slide camera position', () => {
      const slide = create_test_slide({
        camera: {
          position: [20, 10, 30],
          target: [1, 2, 3],
        },
      })

      manager.transition_to_slide(slide)

      expect(camera.position.x).toBe(20)
      expect(camera.position.y).toBe(10)
      expect(camera.position.z).toBe(30)
      expect(controls.target.x).toBe(1)
      expect(controls.target.y).toBe(2)
      expect(controls.target.z).toBe(3)
    })

    it('should update controls after transition', () => {
      const slide = create_test_slide()

      manager.transition_to_slide(slide)

      expect(controls.update).toHaveBeenCalled()
    })

    it('should handle multiple consecutive transitions', () => {
      const slide1 = create_test_slide({
        camera: { position: [1, 1, 1], target: [0, 0, 0] },
      })
      const slide2 = create_test_slide({
        camera: { position: [2, 2, 2], target: [1, 1, 1] },
      })
      const slide3 = create_test_slide({
        camera: { position: [3, 3, 3], target: [2, 2, 2] },
      })

      manager.transition_to_slide(slide1)
      expect(camera.position.x).toBe(1)

      manager.transition_to_slide(slide2)
      expect(camera.position.x).toBe(2)

      manager.transition_to_slide(slide3)
      expect(camera.position.x).toBe(3)
      expect(controls.target.x).toBe(2)
    })
  })

  describe('event emissions', () => {
    it('should emit transitionstart event when transition begins', () => {
      const listener = vi.fn()
      manager.addEventListener('transitionstart', listener)

      const slide = {
        id: 'test-slide',
        settings: { environment: { type: 'none', transparent: false }, models: [] },
        camera: { position: [1, 2, 3] as [number, number, number], target: [0, 0, 0] as [number, number, number] },
      }

      manager.transition_to_slide(slide)

      expect(listener).toHaveBeenCalledTimes(1)
      const event = listener.mock.calls[0][0] as CustomEvent
      expect(event.detail.slide.id).toBe('test-slide')
    })

    it('should emit transitionend event when transition completes', () => {
      const listener = vi.fn()
      manager.addEventListener('transitionend', listener)

      const slide = {
        id: 'test-slide',
        settings: { environment: { type: 'none', transparent: false }, models: [] },
        camera: { position: [1, 2, 3] as [number, number, number], target: [0, 0, 0] as [number, number, number] },
      }

      manager.transition_to_slide(slide)

      expect(listener).toHaveBeenCalledTimes(1)
      const event = listener.mock.calls[0][0] as CustomEvent
      expect(event.detail.slide.id).toBe('test-slide')
    })

    it('should emit events in correct order', () => {
      const events: string[] = []
      manager.addEventListener('transitionstart', () => events.push('start'))
      manager.addEventListener('transitionend', () => events.push('end'))

      const slide = {
        id: 'test-slide',
        settings: { environment: { type: 'none', transparent: false }, models: [] },
        camera: { position: [1, 2, 3] as [number, number, number], target: [0, 0, 0] as [number, number, number] },
      }

      manager.transition_to_slide(slide)

      expect(events).toEqual(['start', 'end'])
    })
  })

  describe('edge cases', () => {
    it('should handle very large coordinate values', () => {
      const slide_camera = {
        position: [1000000, 500000, 750000] as [number, number, number],
        target: [100000, 50000, 75000] as [number, number, number],
      }

      manager.set_camera(slide_camera)

      expect(camera.position.x).toBe(1000000)
      expect(controls.target.x).toBe(100000)
    })

    it('should handle decimal coordinate values', () => {
      const slide_camera = {
        position: [1.5, 2.75, 3.125] as [number, number, number],
        target: [0.1, 0.2, 0.3] as [number, number, number],
      }

      manager.set_camera(slide_camera)

      expect(camera.position.x).toBeCloseTo(1.5)
      expect(camera.position.y).toBeCloseTo(2.75)
      expect(camera.position.z).toBeCloseTo(3.125)
      expect(controls.target.x).toBeCloseTo(0.1)
    })
  })
})

describe('SlideTransitionManager animated transitions', () => {
  let raf: ReturnType<typeof import('./raf_stub').install_raf_stub>
  let anim_camera: THREE.PerspectiveCamera
  let anim_controls: { target: THREE.Vector3; update: () => void }
  let anim_manager: SlideTransitionManager

  beforeEach(async () => {
    const { install_raf_stub } = await import('./raf_stub')
    raf = install_raf_stub()
    anim_camera = new THREE.PerspectiveCamera(75, 800 / 600, 0.1, 1000)
    anim_controls = {
      target: new THREE.Vector3(0, 0, 0),
      update: vi.fn(),
    }
    anim_manager = new SlideTransitionManager(anim_camera, anim_controls)
  })

  afterEach(async () => {
    anim_manager.cancel_transition()
    const { uninstall_raf_stub } = await import('./raf_stub')
    uninstall_raf_stub()
  })

  const make_slide = (id: string, position: [number, number, number]) => ({
    id,
    settings: { environment: { type: 'none', transparent: false }, models: [] },
    camera: { position, target: [0, 0, 0] as [number, number, number] },
  })

  it('should animate the camera to the target over the duration', () => {
    anim_manager.transition_to_slide(make_slide('a', [10, 0, 0]), { duration: 1000, easing: 'linear' })
    expect(anim_manager.is_transitioning).toBe(true)

    raf.step(1000)
    raf.step(1500)
    expect(anim_camera.position.x).toBeCloseTo(5)

    raf.step(2000)
    raf.step(2100)
    expect(anim_camera.position.x).toBeCloseTo(10)
    expect(anim_manager.is_transitioning).toBe(false)
  })

  it('should report cancelled=false on natural completion', () => {
    const ends: boolean[] = []
    anim_manager.addEventListener('transitionend', (event) => {
      ends.push((event as CustomEvent).detail.cancelled)
    })

    anim_manager.transition_to_slide(make_slide('a', [10, 0, 0]), { duration: 500, easing: 'linear' })
    raf.step(1000)
    raf.step(1600)

    expect(ends).toEqual([false])
  })

  it('should abort the running transition when a new one starts', () => {
    const ends: Array<{ id: string; cancelled: boolean }> = []
    anim_manager.addEventListener('transitionend', (event) => {
      const detail = (event as CustomEvent).detail
      ends.push({ id: detail.slide.id, cancelled: detail.cancelled })
    })

    anim_manager.transition_to_slide(make_slide('a', [10, 0, 0]), { duration: 2000, easing: 'linear' })
    raf.step(1000)
    raf.step(1500)

    anim_manager.transition_to_slide(make_slide('b', [0, 20, 0]), { duration: 1000, easing: 'linear' })
    raf.step(1500)
    raf.step(2600)

    expect(ends).toEqual([
      { id: 'a', cancelled: true },
      { id: 'b', cancelled: false },
    ])
    expect(anim_camera.position.y).toBeCloseTo(20)
    expect(anim_manager.is_transitioning).toBe(false)
  })

  it('should stay instant when duration is 0', () => {
    anim_manager.transition_to_slide(make_slide('a', [7, 8, 9]), { duration: 0, easing: 'linear' })
    expect(anim_camera.position.x).toBe(7)
    expect(anim_manager.is_transitioning).toBe(false)
  })
})
