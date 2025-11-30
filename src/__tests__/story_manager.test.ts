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
        type: actual.PCFSoftShadowMap
      },
      capabilities: {
        maxTextureSize: 4096
      }
    })),
    PMREMGenerator: vi.fn().mockImplementation(() => ({
      fromEquirectangular: vi.fn(() => ({ texture: {} })),
      fromScene: vi.fn(() => ({ texture: {} })),
      compileEquirectangularShader: vi.fn(),
      dispose: vi.fn()
    }))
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
        models: []
      },
      camera: {
        position: [0, 5, 10],
        target: [0, 0, 0]
      }
    },
    {
      id: 'slide-2',
      title: 'Second Slide',
      settings: {
        environment: { type: 'sky', transparent: false },
        models: []
      },
      camera: {
        position: [10, 5, 0],
        target: [0, 0, 0]
      },
      annotations: [
        {
          type: '2d',
          position: [0, 2, 0],
          content: '<h1>Test Annotation</h1>'
        },
        {
          type: '3d',
          position: [5, 3, 5],
          content: '3D Label'
        }
      ]
    },
    {
      id: 'slide-3',
      title: 'Third Slide',
      settings: {
        environment: { type: 'room', transparent: false },
        models: []
      },
      camera: {
        position: [0, 10, 5],
        target: [0, 0, 0]
      }
    }
  ]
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
                content: '<img src=x onerror="alert(\'XSS\')">'
              }
            ]
          }
        ]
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

  describe('edge cases', () => {
    it('should handle story with single slide', () => {
      const single_slide_story: StoryType = {
        version: '1.0.0',
        title: 'Single Slide',
        slides: [test_story.slides[0]]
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
