import { describe, it, expect, vi, beforeEach } from 'vitest'
import { Environment } from '../environment/environment'
import { Settings } from '../settings'

// Mock THREE.js to avoid WebGL context issues
vi.mock('three', () => ({
  WebGLRenderer: vi.fn(),
  Scene: vi.fn(() => ({
    background: null,
    environment: null,
    add: vi.fn(),
    remove: vi.fn(),
  })),
  Color: vi.fn(() => ({ isColor: true })),
  AmbientLight: vi.fn(() => ({
    dispose: vi.fn(),
  })),
  PMREMGenerator: vi.fn(() => ({
    compileEquirectangularShader: vi.fn(),
    fromEquirectangular: vi.fn(() => ({ texture: {} })),
    fromScene: vi.fn(() => ({ texture: {} })),
    dispose: vi.fn(),
  })),
  MathUtils: {
    degToRad: vi.fn((deg) => (deg * Math.PI) / 180),
  },
  Vector3: vi.fn(() => ({
    setFromSphericalCoords: vi.fn(() => ({})),
  })),
}))

// Mock THREE.js addons
vi.mock('three/examples/jsm/loaders/RGBELoader', () => ({
  RGBELoader: vi.fn(() => ({
    load: vi.fn(),
  })),
}))

vi.mock('three/examples/jsm/loaders/UltraHDRLoader', () => ({
  UltraHDRLoader: vi.fn(() => ({
    load: vi.fn(),
  })),
}))

vi.mock('three/examples/jsm/objects/Sky.js', () => ({
  Sky: vi.fn(() => ({
    scale: { setScalar: vi.fn() },
    material: {
      uniforms: {
        sunPosition: { value: null },
      },
    },
  })),
}))

vi.mock('three/examples/jsm/environments/RoomEnvironment.js', () => ({
  RoomEnvironment: vi.fn(),
}))

vi.mock('../utils/log', () => ({
  log: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}))

describe('Environment Error Handling', () => {
  let mockViewer: any
  let mockSettings: Settings
  let environment: Environment

  beforeEach(() => {
    vi.clearAllMocks()

    mockViewer = {
      renderer: {},
      scene: {
        background: null,
        environment: null,
        add: vi.fn(),
        remove: vi.fn(),
      },
    }

    mockSettings = {
      addEventListener: vi.fn(),
      get: vi.fn(() => ({ type: 'none' })),
      dispatchEvent: vi.fn(),
    } as any

    environment = new Environment(mockViewer, mockSettings)
  })

  describe('update method error handling', () => {
    it('should handle errors and fallback to color environment', async () => {
      const errorMessage = 'HDR loading failed'

      // Mock HDR loader to throw error
      const { RGBELoader } = await import('three/examples/jsm/loaders/RGBELoader')
      const mockLoad = vi.fn((url, onLoad, onProgress, onError) => {
        if (onError) onError(new Error(errorMessage))
      })
      ;(RGBELoader as any).mockImplementation(() => ({ load: mockLoad }))

      await expect(environment.update({ type: 'hdr', url: 'test.hdr' })).rejects.toThrow(
        'Failed to load HDR texture from test.hdr'
      )

      // Verify fallback behavior - should clear and set color environment
      // Background should be set to a Color instance, environment should be null
      expect(mockViewer.scene.background).not.toBe(null)
      expect(mockViewer.scene.environment).toBe(null)
    })

    it('should handle missing URL for HDR type gracefully', async () => {
      await expect(environment.update({ type: 'hdr' })).resolves.not.toThrow()

      // Should clear environment but not throw error
      expect(mockViewer.scene.background).toBe(null)
      expect(mockViewer.scene.environment).toBe(null)
    })

    it('should handle unknown environment types', async () => {
      await expect(environment.update({ type: 'unknown' as any })).resolves.not.toThrow()

      // Should just clear environment
      expect(mockViewer.scene.background).toBe(null)
      expect(mockViewer.scene.environment).toBe(null)
    })
  })

  describe('dispose method', () => {
    it('should safely dispose all resources', () => {
      // Set up some mock resources
      environment.ambient = { dispose: vi.fn() } as any
      environment.env_map = { dispose: vi.fn() } as any
      environment.texture = { dispose: vi.fn() } as any
      environment.sky = {} as any

      expect(() => environment.dispose()).not.toThrow()

      expect(environment.ambient).toBe(null)
      expect(environment.env_map).toBe(null)
      expect(environment.texture).toBe(null)
      expect(environment.sky).toBe(null)
    })
  })

  describe('EventTarget implementation', () => {
    it('should emit loading event when update starts', async () => {
      const listener = vi.fn()
      environment.addEventListener('loading', listener)

      await environment.update({ type: 'sky' })

      expect(listener).toHaveBeenCalled()
      const event_detail = listener.mock.calls[0][0].detail
      expect(event_detail.type).toBe('sky')
    })

    it('should emit loaded event on successful update', async () => {
      const listener = vi.fn()
      environment.addEventListener('loaded', listener)

      await environment.update({ type: 'room' })

      expect(listener).toHaveBeenCalled()
      const event_detail = listener.mock.calls[0][0].detail
      expect(event_detail.type).toBe('room')
    })

    it('should emit error event on failure', async () => {
      const listener = vi.fn()
      environment.addEventListener('error', listener)

      const errorMessage = 'HDR loading failed'
      const { RGBELoader } = await import('three/examples/jsm/loaders/RGBELoader')
      const mockLoad = vi.fn((url, onLoad, onProgress, onError) => {
        if (onError) onError(new Error(errorMessage))
      })
      ;(RGBELoader as any).mockImplementation(() => ({ load: mockLoad }))

      try {
        await environment.update({ type: 'hdr', url: 'test.hdr' })
      } catch (e) {
        // Expected to throw
      }

      expect(listener).toHaveBeenCalled()
      const event_detail = listener.mock.calls[0][0].detail
      expect(event_detail.error).toBeDefined()
      expect(event_detail.error.component).toBe('Environment')
      expect(event_detail.error.code).toBe('ENVIRONMENT_UPDATE_FAILED')
    })

    it('should emit textureloaded event when HDR loads successfully', async () => {
      const listener = vi.fn()
      environment.addEventListener('textureloaded', listener)

      const mockTexture = { dispose: vi.fn() }
      const { RGBELoader } = await import('three/examples/jsm/loaders/RGBELoader')
      const mockLoad = vi.fn((url, onLoad) => {
        if (onLoad) onLoad(mockTexture)
      })
      ;(RGBELoader as any).mockImplementation(() => ({ load: mockLoad }))

      await environment.update({ type: 'hdr', url: 'test.hdr' })

      expect(listener).toHaveBeenCalled()
      const event_detail = listener.mock.calls[0][0].detail
      expect(event_detail.texture).toBeDefined()
    })
  })
})
