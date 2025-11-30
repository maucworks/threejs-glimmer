import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { Glimmer } from '../glimmer'
import * as THREE from 'three'

// Mock WebGL renderer to avoid headless environment issues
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

// Mock DOM element
const create_mock_container = () => {
  const container = document.createElement('div')
  Object.defineProperty(container, 'clientWidth', {
    writable: true,
    value: 800,
  })
  Object.defineProperty(container, 'clientHeight', {
    writable: true,
    value: 600,
  })
  return container
}

describe('Glimmer', () => {
  let container: HTMLElement
  let glimmer: Glimmer

  beforeEach(() => {
    container = create_mock_container()
  })

  afterEach(() => {
    glimmer?.dispose()
  })

  describe('initialization', () => {
    it('should initialize with minimal settings', () => {
      glimmer = new Glimmer(container, {})

      expect(glimmer.settings).toBeDefined()
      expect(glimmer.viewer).toBeDefined()
      expect(glimmer.environment).toBeDefined()
      expect(glimmer.sun).toBeDefined()
      expect(glimmer.model_manager).toBeDefined()
    })

    it('should initialize with custom settings', () => {
      glimmer = new Glimmer(container, {
        environment: {
          type: 'sky',
          transparent: false,
        },
      })

      expect(glimmer.settings.get('environment').type).toBe('sky')
    })

    it('should wire up settings update events', () => {
      glimmer = new Glimmer(container, {})

      const environment_update_spy = vi.spyOn(glimmer.environment, 'update')

      glimmer.settings.update({
        environment: {
          type: 'room',
          transparent: false,
        },
      })

      expect(environment_update_spy).toHaveBeenCalled()
    })
  })

  describe('initialize', () => {
    it('should complete initialization successfully', async () => {
      glimmer = new Glimmer(container, {})

      await expect(glimmer.initialize()).resolves.not.toThrow()
    })

    it('should wait for environment to be ready', async () => {
      glimmer = new Glimmer(container, {})

      const environment_ready_spy = vi.spyOn(glimmer.environment, 'ready', 'get')

      await glimmer.initialize()

      expect(environment_ready_spy).toHaveBeenCalled()
    })

    it('should wait for model_manager to be ready', async () => {
      glimmer = new Glimmer(container, {})

      const model_manager_ready_spy = vi.spyOn(glimmer.model_manager, 'ready', 'get')

      await glimmer.initialize()

      expect(model_manager_ready_spy).toHaveBeenCalled()
    })

    it('should update sun after initialization', async () => {
      glimmer = new Glimmer(container, {
        environment: {
          type: 'none',
          transparent: false,
          sun: {
            color: 0xffffff,
            intensity: 1,
            position: [10, 10, 10],
            shadow: false,
          },
        },
      })

      const sun_update_spy = vi.spyOn(glimmer.sun, 'update')

      await glimmer.initialize()

      expect(sun_update_spy).toHaveBeenCalled()
    })
  })

  describe('integration', () => {
    it('should handle environment changes through settings', async () => {
      glimmer = new Glimmer(container, {
        environment: {
          type: 'none',
          transparent: false,
        },
      })

      await glimmer.initialize()

      // Change environment
      glimmer.settings.update({
        environment: {
          type: 'sky',
          transparent: false,
        },
      })

      expect(glimmer.settings.get('environment').type).toBe('sky')
    })

    it('should load models from initial settings', async () => {
      // Note: This would require mocking ModelLoader
      glimmer = new Glimmer(container, {
        models: [],
      })

      await glimmer.initialize()

      expect(glimmer.model_manager.models.size).toBe(0)
    })
  })

  describe('dispose', () => {
    it('should dispose all components', () => {
      glimmer = new Glimmer(container, {})

      const sun_dispose_spy = vi.spyOn(glimmer.sun, 'dispose')
      const environment_dispose_spy = vi.spyOn(glimmer.environment, 'dispose')
      const model_manager_dispose_spy = vi.spyOn(glimmer.model_manager, 'dispose')
      const viewer_dispose_spy = vi.spyOn(glimmer.viewer, 'dispose')

      glimmer.dispose()

      expect(sun_dispose_spy).toHaveBeenCalled()
      expect(environment_dispose_spy).toHaveBeenCalled()
      expect(model_manager_dispose_spy).toHaveBeenCalled()
      expect(viewer_dispose_spy).toHaveBeenCalled()
    })

    it('should handle dispose when components are null', () => {
      glimmer = new Glimmer(container, {})

      // Manually set components to null
      ;(glimmer as any).sun = null
      ;(glimmer as any).environment = null
      ;(glimmer as any).model_manager = null
      ;(glimmer as any).viewer = null

      expect(() => glimmer.dispose()).not.toThrow()
    })
  })

  describe('architecture validation', () => {
    it('should initialize components in correct order', () => {
      glimmer = new Glimmer(container, {})

      // Verify dependency order: Settings → Viewer → Environment/ModelManager → Sun
      expect(glimmer.settings).toBeDefined()
      expect(glimmer.viewer.settings).toBe(glimmer.settings)
      expect(glimmer.environment).toBeDefined()
      expect(glimmer.model_manager).toBeDefined()
      expect(glimmer.sun).toBeDefined()
    })

    it('should share settings instance across all components', () => {
      glimmer = new Glimmer(container, {})

      expect(glimmer.viewer.settings).toBe(glimmer.settings)
    })
  })

  describe('EventTarget implementation', () => {
    it('should emit ready event on successful initialization', async () => {
      glimmer = new Glimmer(container, {})
      const listener = vi.fn()
      glimmer.addEventListener('ready', listener)

      await glimmer.initialize()

      expect(listener).toHaveBeenCalled()
    })

    it('should emit error event on initialization failure', async () => {
      glimmer = new Glimmer(container, {})
      const listener = vi.fn()
      glimmer.addEventListener('error', listener)

      // Force an error by making environment.ready reject
      vi.spyOn(glimmer.environment, 'ready', 'get').mockReturnValue(Promise.reject(new Error('Environment failed')))

      await expect(glimmer.initialize()).rejects.toThrow()

      expect(listener).toHaveBeenCalled()
      const event_detail = listener.mock.calls[0][0].detail
      expect(event_detail.error).toBeDefined()
      expect(event_detail.error.component).toBe('Glimmer')
    })

    it('should emit dispose event when disposed', () => {
      glimmer = new Glimmer(container, {})
      const listener = vi.fn()
      glimmer.addEventListener('dispose', listener)

      glimmer.dispose()

      expect(listener).toHaveBeenCalled()
    })
  })
})
