import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { StoryManager } from '../story/story_manager'
import { Glimmer } from '../glimmer'
import type { StoryType } from '../story/schema'
import * as THREE from 'three'

// Mock WebGL renderer
vi.mock('three', async () => {
  const actual = await vi.importActual<typeof THREE>('three')
  return {
    ...actual,
    WebGLRenderer: vi.fn().mockImplementation(() => ({
      setSize: vi.fn(),
      setPixelRatio: vi.fn(),
      render: vi.fn(),
      compile: vi.fn(),
      getRenderTarget: vi.fn(() => null),
      setRenderTarget: vi.fn(),
      getSize: vi.fn((target: THREE.Vector2) => {
        target.set(800, 600)
        return target
      }),
      dispose: vi.fn(),
      domElement: document.createElement('canvas'),
      toneMapping: actual.ACESFilmicToneMapping,
      outputColorSpace: actual.SRGBColorSpace,
      shadowMap: {
        enabled: false,
        type: actual.PCFSoftShadowMap,
      },
      capabilities: {
        maxTextureSize: 4096,
      },
    })),
    PMREMGenerator: vi.fn().mockImplementation(() => ({
      fromEquirectangular: vi.fn(() => ({ texture: {} })),
      fromScene: vi.fn(() => ({ texture: {} })),
      compileEquirectangularShader: vi.fn(),
      dispose: vi.fn(),
    })),
  }
})

const create_mock_container = () => {
  const container = document.createElement('div')
  Object.defineProperty(container, 'clientWidth', { writable: true, value: 800 })
  Object.defineProperty(container, 'clientHeight', { writable: true, value: 600 })
  document.body.appendChild(container)
  return container
}

const create_test_story = (): StoryType => ({
  version: '1.0.0',
  title: 'Test Story',
  description: 'A test story for unit testing',
  slides: [
    {
      id: 'slide-1',
      title: 'First Slide',
      settings: {
        environment: { type: 'none', transparent: false },
        models: [],
      },
      camera: {
        position: [0, 5, 10],
        target: [0, 0, 0],
      },
    },
    {
      id: 'slide-2',
      title: 'Second Slide',
      settings: {
        environment: { type: 'sky', transparent: false },
        models: [],
      },
      camera: {
        position: [10, 5, 0],
        target: [0, 0, 0],
      },
      annotations: [
        {
          type: '2d',
          position: [0, 2, 0],
          content: '<h1>Test Annotation</h1>',
        },
        {
          type: '3d',
          position: [5, 3, 5],
          content: '3D Label',
        },
      ],
    },
    {
      id: 'slide-3',
      title: 'Third Slide',
      settings: {
        environment: { type: 'room', transparent: false },
        models: [],
      },
      camera: {
        position: [0, 10, 5],
        target: [0, 0, 0],
      },
    },
  ],
})

describe('StoryManager', () => {
  let container: HTMLElement
  let glimmer: Glimmer
  let story_manager: StoryManager
  let test_story: StoryType

  beforeEach(async () => {
    // Reset settings singleton
    ;(await import('../settings')).Settings['instance' as any] = undefined

    container = create_mock_container()
    test_story = create_test_story()
    glimmer = new Glimmer(container, {})
    await glimmer.initialize()

    // Initialize StoryManager for most tests
    story_manager = new StoryManager(glimmer, test_story)
  })

  afterEach(() => {
    story_manager?.dispose()
    glimmer?.dispose()
    container?.remove()
  })

  describe('initialization', () => {
    it('should initialize with story object', () => {
      expect(story_manager).toBeDefined()
      expect(story_manager.total_slides).toBe(3)
      expect(story_manager.current_slide_index).toBe(0)
    })

    it('should stop auto-orbit animation on initialization', () => {
      const spy = vi.spyOn(glimmer.viewer, 'stop_camera_orbit_animation')

      // Create new StoryManager to test initialization
      const test_story_manager = new StoryManager(glimmer, test_story)

      expect(spy).toHaveBeenCalled()

      test_story_manager.dispose()
      spy.mockRestore()
    })

    it('should initialize with JSON string', () => {
      const json = JSON.stringify(test_story)
      story_manager = new StoryManager(glimmer, json)

      expect(story_manager.total_slides).toBe(3)
      expect(story_manager.current_slide.id).toBe('slide-1')
    })

    it('should throw error for invalid JSON string', () => {
      expect(() => {
        story_manager = new StoryManager(glimmer, 'invalid json')
      }).toThrow()
    })

    it('should throw error for invalid story schema', () => {
      const invalid_story = { ...test_story, slides: [] } // Empty slides

      expect(() => {
        story_manager = new StoryManager(glimmer, invalid_story as any)
      }).toThrow()
    })

    it('should start at first slide', () => {
      story_manager = new StoryManager(glimmer, test_story)

      expect(story_manager.current_slide_index).toBe(0)
      expect(story_manager.current_slide.id).toBe('slide-1')
    })
  })

  describe('navigation', () => {
    beforeEach(() => {
      story_manager = new StoryManager(glimmer, test_story)
    })

    it('should navigate to next slide', () => {
      story_manager.next()

      expect(story_manager.current_slide_index).toBe(1)
      expect(story_manager.current_slide.id).toBe('slide-2')
    })

    it('should navigate to previous slide', () => {
      story_manager.goto(1)
      story_manager.prev()

      expect(story_manager.current_slide_index).toBe(0)
      expect(story_manager.current_slide.id).toBe('slide-1')
    })

    it('should navigate to home (first slide)', () => {
      story_manager.goto(2)
      story_manager.home()

      expect(story_manager.current_slide_index).toBe(0)
      expect(story_manager.current_slide.id).toBe('slide-1')
    })

    it('should navigate to specific slide by index', () => {
      story_manager.goto(2)

      expect(story_manager.current_slide_index).toBe(2)
      expect(story_manager.current_slide.id).toBe('slide-3')
    })

    it('should not navigate beyond last slide', () => {
      story_manager.goto(2)
      story_manager.next()

      expect(story_manager.current_slide_index).toBe(2) // Still at last slide
    })

    it('should not navigate before first slide', () => {
      story_manager.prev()

      expect(story_manager.current_slide_index).toBe(0) // Still at first slide
    })

    it('should handle invalid goto index', () => {
      story_manager.goto(-1)
      expect(story_manager.current_slide_index).toBe(0) // No change

      story_manager.goto(999)
      expect(story_manager.current_slide_index).toBe(0) // No change
    })
  })

  describe('camera updates', () => {
    beforeEach(() => {
      story_manager = new StoryManager(glimmer, test_story)
    })

    it('should update camera position on slide change', () => {
      story_manager.goto(1) // Slide 2: [10, 5, 0]

      expect(glimmer.viewer.camera.position.x).toBeCloseTo(10)
      expect(glimmer.viewer.camera.position.y).toBeCloseTo(5)
      expect(glimmer.viewer.camera.position.z).toBeCloseTo(0)
    })

    it('should update camera target on slide change', () => {
      story_manager.goto(1)

      expect(glimmer.viewer.controls.target.x).toBe(0)
      expect(glimmer.viewer.controls.target.y).toBe(0)
      expect(glimmer.viewer.controls.target.z).toBe(0)
    })
  })

  describe('settings integration', () => {
    beforeEach(() => {
      story_manager = new StoryManager(glimmer, test_story)
    })

    it('should update Glimmer settings on slide change', () => {
      story_manager.goto(1) // Slide 2: sky environment

      expect(glimmer.settings.get('environment').type).toBe('sky')
    })

    it('should emit slidechange event', () => {
      const listener = vi.fn()
      story_manager.addEventListener('slidechange', listener)

      story_manager.goto(1)

      expect(listener).toHaveBeenCalled()
      const event_detail = listener.mock.calls[0][0].detail
      expect(event_detail.index).toBe(1)
      expect(event_detail.total).toBe(3)
      expect(event_detail.slide.id).toBe('slide-2')
    })
  })

  describe('annotations', () => {
    beforeEach(() => {
      story_manager = new StoryManager(glimmer, test_story)
    })

    it('should render 2D annotations', () => {
      story_manager.goto(1) // Slide 2 has annotations

      const annotations_2d = container.querySelectorAll('.glimmer-annotation-2d')
      expect(annotations_2d.length).toBe(1)
      expect(annotations_2d[0].innerHTML).toContain('Test Annotation')
    })

    // Note: 3D sprite annotations require canvas context, which isn't available in jsdom
    it.skip('should render 3D annotations', () => {
      story_manager.goto(1) // Slide 2 has annotations

      const annotation_group = glimmer.viewer.scene.getObjectByName('story-annotations')
      expect(annotation_group).toBeDefined()
      expect(annotation_group?.children.length).toBeGreaterThan(0)
    })

    it('should clear annotations when navigating', () => {
      story_manager.goto(1) // Has annotations
      story_manager.goto(0) // No annotations

      const annotations_2d = container.querySelectorAll('.glimmer-annotation-2d')
      expect(annotations_2d.length).toBe(0)
    })

    it('should sanitize HTML content to prevent XSS attacks', () => {
      const xss_story: StoryType = {
        version: '1.0.0',
        title: 'XSS Test',
        description: 'Test XSS protection',
        slides: [
          {
            id: 'xss-test',
            settings: { environment: { type: 'none', transparent: false }, models: [] },
            camera: { position: [0, 0, 10], target: [0, 0, 0] },
            annotations: [
              {
                type: '2d',
                position: [50, 50, 0],
                content: '<img src=x onerror="alert(\'XSS\')">',
              },
            ],
          },
        ],
      }

      const xss_manager = new StoryManager(glimmer, xss_story)
      const annotation_el = container.querySelector('.glimmer-annotation-2d')

      // DOMPurify should strip the onerror attribute
      expect(annotation_el?.innerHTML).toBe('<img src="x">')
      expect(annotation_el?.innerHTML).not.toContain('onerror')
      expect(annotation_el?.innerHTML).not.toContain('alert')

      xss_manager.dispose()
    })
  })

  describe('event triggers', () => {
    beforeEach(() => {
      story_manager = new StoryManager(glimmer, test_story)
    })

    it('should register forward trigger with DOM element', () => {
      const btn = document.createElement('button')
      story_manager.register_forward(btn)

      btn.click()

      expect(story_manager.current_slide_index).toBe(1)
    })

    it('should register backward trigger with DOM element', () => {
      story_manager.goto(1)
      const btn = document.createElement('button')
      story_manager.register_backward(btn)

      btn.click()

      expect(story_manager.current_slide_index).toBe(0)
    })

    it('should register home trigger with DOM element', () => {
      story_manager.goto(2)
      const btn = document.createElement('button')
      story_manager.register_home(btn)

      btn.click()

      expect(story_manager.current_slide_index).toBe(0)
    })

    it('should register trigger with custom event name', () => {
      story_manager.register_forward('customNext')

      window.dispatchEvent(new Event('customNext'))

      expect(story_manager.current_slide_index).toBe(1)
    })
  })

  describe('authoring', () => {
    beforeEach(() => {
      story_manager = new StoryManager(glimmer, test_story)
    })

    it('should capture current state as new slide', () => {
      glimmer.viewer.camera.position.set(5, 10, 15)
      glimmer.viewer.controls.target.set(1, 2, 3)

      const captured = story_manager.capture_current_state('new-slide', 'New Slide')

      expect(captured.id).toBe('new-slide')
      expect(captured.title).toBe('New Slide')
      expect(captured.camera.position).toEqual([5, 10, 15])
      expect(captured.camera.target).toEqual([1, 2, 3])
    })

    it('should export story as JSON string', () => {
      const exported = story_manager.export_story()
      const parsed = JSON.parse(exported)

      expect(parsed.title).toBe('Test Story')
      expect(parsed.slides.length).toBe(3)
    })
  })

  describe('dispose', () => {
    it('should cleanup all resources', () => {
      // Dispose existing story_manager first
      story_manager.dispose()

      // Create new one for this test
      story_manager = new StoryManager(glimmer, test_story)

      const btn = document.createElement('button')
      story_manager.register_forward(btn)

      story_manager.dispose()

      // Annotation container should be removed
      const annotation_container = container.querySelector('.glimmer-annotations')
      expect(annotation_container).toBeNull()

      // 3D annotation group should be removed from scene
      const annotation_group = glimmer.viewer.scene.getObjectByName('story-annotations')
      expect(annotation_group).toBeUndefined()
    })

    it('should stop orbit animation on dispose', () => {
      const spy = vi.spyOn(glimmer.viewer, 'stop_camera_orbit_animation')

      story_manager.dispose()

      expect(spy).toHaveBeenCalled()
      spy.mockRestore()
    })

    it('should remove event listeners on dispose', () => {
      story_manager = new StoryManager(glimmer, test_story)

      const btn = document.createElement('button')
      story_manager.register_forward(btn)

      story_manager.dispose()

      // Click should not navigate after dispose
      const prev_index = glimmer.settings.get('environment').type
      btn.click()

      // Settings should not have changed (story_manager disposed)
      expect(glimmer.settings.get('environment').type).toBe(prev_index)
    })
  })

  describe('CRUD operations', () => {
    beforeEach(() => {
      story_manager = new StoryManager(glimmer, test_story)
    })

    describe('add_slide', () => {
      it('should add slide to end by default', () => {
        const new_slide = story_manager.capture_current_state('new-slide', 'New Slide')
        const index = story_manager.add_slide(new_slide)

        expect(index).toBe(3)
        expect(story_manager.total_slides).toBe(4)
        expect(story_manager.story_info.title).toBe('Test Story') // Unchanged
      })

      it('should add slide at specific index', () => {
        const new_slide = story_manager.capture_current_state('inserted-slide', 'Inserted')
        const index = story_manager.add_slide(new_slide, 1)

        expect(index).toBe(1)
        expect(story_manager.total_slides).toBe(4)
        // Original slide-2 should now be at index 2
        story_manager.goto(2)
        expect(story_manager.current_slide.id).toBe('slide-2')
      })

      it('should emit storychange event on add', () => {
        const listener = vi.fn()
        story_manager.addEventListener('storychange', listener)

        const new_slide = story_manager.capture_current_state('new-slide')
        story_manager.add_slide(new_slide)

        expect(listener).toHaveBeenCalled()
        const detail = listener.mock.calls[0][0].detail
        expect(detail.action).toBe('add')
        expect(detail.affected_index).toBe(3)
        expect(detail.total).toBe(4)
      })

      it('should validate slide before adding', () => {
        const invalid_slide = { id: 'bad-slide' } // Missing required fields

        expect(() => {
          story_manager.add_slide(invalid_slide as any)
        }).toThrow()
      })

      it('should clamp index to valid range', () => {
        const new_slide = story_manager.capture_current_state('test')

        // Negative index → insert at 0
        const index1 = story_manager.add_slide(new_slide, -10)
        expect(index1).toBe(0)

        // Index > length → append
        const index2 = story_manager.add_slide(new_slide, 999)
        expect(index2).toBe(4) // 3 original + 1 just added = 4 total, append at index 4
      })
    })

    describe('update_slide', () => {
      it('should update slide at index', () => {
        story_manager.update_slide(1, { title: 'Updated Title' })

        story_manager.goto(1)
        expect(story_manager.current_slide.title).toBe('Updated Title')
        expect(story_manager.current_slide.id).toBe('slide-2') // ID unchanged
      })

      it('should merge partial updates', () => {
        const original_camera = test_story.slides[1].camera
        story_manager.update_slide(1, { title: 'New Title' })

        story_manager.goto(1)
        expect(story_manager.current_slide.camera).toEqual(original_camera) // Unchanged
      })

      it('should re-render current slide if updated', () => {
        story_manager.goto(1)
        const spy = vi.spyOn(story_manager, 'goto')

        story_manager.update_slide(1, { title: 'Updated' })

        expect(spy).toHaveBeenCalledWith(1) // Re-render current slide
        spy.mockRestore()
      })

      it('should emit storychange event on update', () => {
        const listener = vi.fn()
        story_manager.addEventListener('storychange', listener)

        story_manager.update_slide(0, { title: 'Updated' })

        expect(listener).toHaveBeenCalled()
        const detail = listener.mock.calls[0][0].detail
        expect(detail.action).toBe('update')
        expect(detail.affected_index).toBe(0)
      })

      it('should throw error for invalid index', () => {
        expect(() => {
          story_manager.update_slide(-1, { title: 'Bad' })
        }).toThrow(/Invalid slide index/)

        expect(() => {
          story_manager.update_slide(999, { title: 'Bad' })
        }).toThrow(/Invalid slide index/)
      })

      it('should validate updated slide', () => {
        expect(() => {
          story_manager.update_slide(0, { camera: { position: [1, 2] } } as any) // Invalid camera
        }).toThrow()
      })
    })

    describe('delete_slide', () => {
      it('should delete slide at index', () => {
        story_manager.delete_slide(1)

        expect(story_manager.total_slides).toBe(2)
        // slide-3 should now be at index 1
        story_manager.goto(1)
        expect(story_manager.current_slide.id).toBe('slide-3')
      })

      it('should adjust current_index if deleted slide is after current', () => {
        story_manager.goto(0)
        story_manager.delete_slide(2)

        expect(story_manager.current_slide_index).toBe(0) // Unchanged
      })

      it('should adjust current_index if deleted slide is current', () => {
        story_manager.goto(2) // Last slide
        story_manager.delete_slide(2)

        expect(story_manager.current_slide_index).toBe(1) // Moved back
      })

      it('should navigate to adjusted slide after delete', () => {
        story_manager.goto(2)
        const spy = vi.spyOn(story_manager, 'goto')

        story_manager.delete_slide(2)

        expect(spy).toHaveBeenCalledWith(1) // Navigate to new last slide
        spy.mockRestore()
      })

      it('should emit storychange event on delete', () => {
        const listener = vi.fn()
        story_manager.addEventListener('storychange', listener)

        story_manager.delete_slide(1)

        expect(listener).toHaveBeenCalled()
        const detail = listener.mock.calls[0][0].detail
        expect(detail.action).toBe('delete')
        expect(detail.affected_index).toBe(1)
        expect(detail.total).toBe(2)
      })

      it('should throw error for invalid index', () => {
        expect(() => {
          story_manager.delete_slide(-1)
        }).toThrow(/Invalid slide index/)

        expect(() => {
          story_manager.delete_slide(999)
        }).toThrow(/Invalid slide index/)
      })

      it('should prevent deleting last slide', () => {
        const single_slide_story: StoryType = {
          version: '1.0.0',
          title: 'Single Slide',
          slides: [test_story.slides[0]],
        }

        const single_story_manager = new StoryManager(glimmer, single_slide_story)

        expect(() => {
          single_story_manager.delete_slide(0)
        }).toThrow(/Cannot delete the last slide/)

        single_story_manager.dispose()
      })
    })

    describe('reorder_slides', () => {
      it('should move slide forward', () => {
        story_manager.reorder_slides(0, 2) // Move first to third position

        expect(story_manager.total_slides).toBe(3)
        story_manager.goto(2)
        expect(story_manager.current_slide.id).toBe('slide-1') // Was first, now third
      })

      it('should move slide backward', () => {
        story_manager.reorder_slides(2, 0) // Move third to first position

        story_manager.goto(0)
        expect(story_manager.current_slide.id).toBe('slide-3') // Was third, now first
      })

      it('should adjust current_index when moving current slide', () => {
        story_manager.goto(0)
        story_manager.reorder_slides(0, 2)

        expect(story_manager.current_slide_index).toBe(2) // Followed the slide
      })

      it('should adjust current_index when reordering around current slide', () => {
        story_manager.goto(1)
        story_manager.reorder_slides(2, 0) // Move slide after current to before

        expect(story_manager.current_slide_index).toBe(2) // Shifted forward
      })

      it('should emit storychange event on reorder', () => {
        const listener = vi.fn()
        story_manager.addEventListener('storychange', listener)

        story_manager.reorder_slides(0, 2)

        expect(listener).toHaveBeenCalled()
        const detail = listener.mock.calls[0][0].detail
        expect(detail.action).toBe('reorder')
        expect(detail.affected_index).toBe(0)
      })

      it('should throw error for invalid indices', () => {
        expect(() => {
          story_manager.reorder_slides(-1, 1)
        }).toThrow(/Invalid from_index/)

        expect(() => {
          story_manager.reorder_slides(0, 999)
        }).toThrow(/Invalid to_index/)
      })

      it('should do nothing when from === to', () => {
        const listener = vi.fn()
        story_manager.addEventListener('storychange', listener)

        story_manager.reorder_slides(1, 1)

        expect(listener).not.toHaveBeenCalled()
      })
    })

    describe('replace_story', () => {
      it('should replace story with new object', () => {
        const new_story: StoryType = {
          version: '1.0.0',
          title: 'New Story',
          slides: [test_story.slides[0]],
        }

        story_manager.replace_story(new_story)

        expect(story_manager.story_info.title).toBe('New Story')
        expect(story_manager.total_slides).toBe(1)
        expect(story_manager.current_slide_index).toBe(0)
      })

      it('should replace story with JSON string', () => {
        const new_story = { ...test_story, title: 'Replaced Story' }
        story_manager.replace_story(JSON.stringify(new_story))

        expect(story_manager.story_info.title).toBe('Replaced Story')
      })

      it('should reset to first slide', () => {
        story_manager.goto(2)

        const new_story = { ...test_story, title: 'Reset Story' }
        story_manager.replace_story(new_story)

        expect(story_manager.current_slide_index).toBe(0)
      })

      it('should emit storychange event on replace', () => {
        const listener = vi.fn()
        story_manager.addEventListener('storychange', listener)

        story_manager.replace_story(test_story)

        expect(listener).toHaveBeenCalled()
        const detail = listener.mock.calls[0][0].detail
        expect(detail.action).toBe('replace')
      })

      it('should throw error for invalid story', () => {
        expect(() => {
          story_manager.replace_story('invalid json')
        }).toThrow()
      })
    })
  })

  describe('edge cases', () => {
    it('should handle story with single slide', () => {
      const single_slide_story: StoryType = {
        version: '1.0.0',
        title: 'Single Slide',
        slides: [test_story.slides[0]],
      }

      story_manager = new StoryManager(glimmer, single_slide_story)

      expect(story_manager.total_slides).toBe(1)
      story_manager.next() // Should not navigate
      expect(story_manager.current_slide_index).toBe(0)
    })

    it('should handle slides without annotations', () => {
      story_manager = new StoryManager(glimmer, test_story)
      story_manager.goto(0) // First slide has no annotations

      const annotations_2d = container.querySelectorAll('.glimmer-annotation-2d')
      expect(annotations_2d.length).toBe(0)
    })
  })
})

describe('StoryManager sun transitions', () => {
  let raf: ReturnType<typeof import('./raf_stub').install_raf_stub>
  let solar_container: HTMLElement
  let solar_glimmer: Glimmer
  let update_spy: ReturnType<typeof vi.spyOn>

  const solar_slide = (
    id: string,
    position: [number, number, number],
    datetime: string
  ): StoryType['slides'][number] => ({
    id,
    title: id,
    settings: {
      environment: {
        type: 'sky',
        transparent: false,
        sun: {
          color: 16777215,
          intensity: 1.5,
          position: [60, 100, 40] as [number, number, number],
          shadow: false,
          solar: { latitude: 52.09, longitude: 4.31, datetime },
        },
      },
      models: [],
    },
    camera: { position, target: [0, 0, 0] as [number, number, number] },
  })

  const solar_story = (): StoryType => ({
    version: '1.0.0',
    title: 'Solar Story',
    transition: { duration: 1000, easing: 'linear' },
    slides: [
      solar_slide('morning', [0, 5, 10], '2026-06-21T12:00:00Z'),
      solar_slide('afternoon', [10, 5, 0], '2026-06-21T14:00:00Z'),
    ],
  })

  const last_solar_datetime = (): string | undefined => {
    const calls = update_spy.mock.calls
    if (calls.length === 0) return undefined
    const last = calls[calls.length - 1][0] as { environment?: { sun?: { solar?: { datetime?: string } } } }
    return last.environment?.sun?.solar?.datetime
  }

  beforeEach(async () => {
    const { install_raf_stub } = await import('./raf_stub')
    raf = install_raf_stub()
    ;(await import('../settings')).Settings['instance' as any] = undefined
    solar_container = create_mock_container()
    solar_glimmer = new Glimmer(solar_container, {})
    await solar_glimmer.initialize()
    update_spy = vi.spyOn(solar_glimmer.settings, 'update')
  })

  afterEach(async () => {
    update_spy.mockRestore()
    const { uninstall_raf_stub } = await import('./raf_stub')
    uninstall_raf_stub()
    solar_glimmer?.dispose()
    solar_container?.remove()
  })

  it('should tween solar datetime between slides', () => {
    const sm = new StoryManager(solar_glimmer, solar_story())
    sm.goto(1)

    raf.step(1000)
    raf.step(1500)
    expect(last_solar_datetime()).toBe('2026-06-21T13:00:00.000Z')

    raf.step(2000)
    raf.step(2100)
    expect(last_solar_datetime()).toBe('2026-06-21T14:00:00.000Z')
    sm.dispose()
  })

  it('should not tween when slides lack solar datetimes', () => {
    const sm = new StoryManager(solar_glimmer, create_test_story())
    const calls_before = update_spy.mock.calls.length
    sm.goto(1)
    raf.step(1000)
    raf.step(2000)
    // Only the single synchronous settings update from goto, no tween frames
    expect(update_spy.mock.calls.length).toBe(calls_before + 1)
    sm.dispose()
  })

  it('should abort the sun tween when navigating again', () => {
    const sm = new StoryManager(solar_glimmer, solar_story())
    sm.goto(1)
    raf.step(1000)
    raf.step(1500)

    sm.goto(0)
    raf.step(1500)
    raf.step(2600)
    expect(last_solar_datetime()).toBe('2026-06-21T12:00:00.000Z')
    sm.dispose()
  })

  it('should stop sun updates after dispose', () => {
    const sm = new StoryManager(solar_glimmer, solar_story())
    sm.goto(1)
    raf.step(1000)
    raf.step(1300)
    sm.dispose()
    const calls_at_dispose = update_spy.mock.calls.length
    raf.step(2000)
    raf.step(3000)
    expect(update_spy.mock.calls.length).toBe(calls_at_dispose)
  })
})

describe('StoryManager keyboard navigation', () => {
  let keyboard_container: HTMLElement
  let keyboard_glimmer: Glimmer
  let keyboard_story: StoryManager

  beforeEach(async () => {
    ;(await import('../settings')).Settings['instance' as any] = undefined
    keyboard_container = create_mock_container()
    keyboard_glimmer = new Glimmer(keyboard_container, {})
    await keyboard_glimmer.initialize()
    keyboard_story = new StoryManager(keyboard_glimmer, create_test_story())
  })

  afterEach(() => {
    keyboard_story?.dispose()
    keyboard_glimmer?.dispose()
    keyboard_container?.remove()
  })

  it('should navigate with arrow keys after register_keyboard', () => {
    keyboard_story.register_keyboard()
    expect(keyboard_story.current_slide_index).toBe(0)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))
    expect(keyboard_story.current_slide_index).toBe(1)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }))
    expect(keyboard_story.current_slide_index).toBe(0)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    expect(keyboard_story.current_slide_index).toBe(0)
  })

  it('should support custom key bindings', () => {
    keyboard_story.register_keyboard({ forward: ['n'], backward: ['p'], home: ['h'] })
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n' }))
    expect(keyboard_story.current_slide_index).toBe(1)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'h' }))
    expect(keyboard_story.current_slide_index).toBe(0)
  })
})
