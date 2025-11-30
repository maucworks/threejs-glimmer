import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { Viewer } from '../viewer/viewer'
import { Settings } from '../settings'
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

describe('Viewer', () => {
  let container: HTMLElement
  let settings: Settings
  let viewer: Viewer

  beforeEach(() => {
    // Reset Settings singleton
    ;(Settings as any).instance = undefined
    settings = Settings.use({})
    container = create_mock_container()
  })

  afterEach(() => {
    viewer?.dispose()
  })

  describe('initialization', () => {
    it('should create viewer with valid container and settings', () => {
      viewer = new Viewer(container, settings)

      expect(viewer.scene).toBeInstanceOf(THREE.Scene)
      expect(viewer.camera).toBeInstanceOf(THREE.PerspectiveCamera)
      expect(viewer.renderer).toBeDefined()
      expect(viewer.renderer.setSize).toBeDefined()
      expect(viewer.controls).toBeDefined()
    })

    it('should set correct camera aspect ratio based on container', () => {
      viewer = new Viewer(container, settings)

      const expected_aspect = container.clientWidth / container.clientHeight
      expect(viewer.camera.aspect).toBe(expected_aspect)
    })

    it('should append renderer canvas to container', () => {
      viewer = new Viewer(container, settings)

      expect(container.children.length).toBe(1)
      expect(container.children[0]).toBe(viewer.renderer.domElement)
    })

    it('should configure renderer correctly', () => {
      viewer = new Viewer(container, settings)

      expect(viewer.renderer.toneMapping).toBe(THREE.ACESFilmicToneMapping)
      expect(viewer.renderer.outputColorSpace).toBe(THREE.SRGBColorSpace)
    })
  })

  describe('animation system', () => {
    beforeEach(() => {
      viewer = new Viewer(container, settings)
    })

    it('should register animation mixer', () => {
      const mixer = new THREE.AnimationMixer(new THREE.Group())
      viewer.register_animation_mixer(mixer)

      expect((viewer as any).animation_mixers.has(mixer)).toBe(true)
    })

    it('should unregister animation mixer', () => {
      const mixer = new THREE.AnimationMixer(new THREE.Group())
      viewer.register_animation_mixer(mixer)
      viewer.unregister_animation_mixer(mixer)

      expect((viewer as any).animation_mixers.has(mixer)).toBe(false)
    })

    it('should register animation callback', () => {
      const callback = vi.fn()
      viewer.register_animation_callback(callback)

      expect((viewer as any).animation_callbacks.has(callback)).toBe(true)
    })

    it('should unregister animation callback', () => {
      const callback = vi.fn()
      viewer.register_animation_callback(callback)
      viewer.unregister_animation_callback(callback)

      expect((viewer as any).animation_callbacks.has(callback)).toBe(false)
    })
  })

  describe('resolution material tracking', () => {
    beforeEach(() => {
      viewer = new Viewer(container, settings)
    })

    it('should register material with resolution property', () => {
      const mock_material = { resolution: new THREE.Vector2() }
      viewer.register_resolution_material(mock_material)

      expect((viewer as any)._resolution_materials.has(mock_material)).toBe(true)
    })

    it('should unregister resolution material', () => {
      const mock_material = { resolution: new THREE.Vector2() }
      viewer.register_resolution_material(mock_material)
      viewer.unregister_resolution_material(mock_material)

      expect((viewer as any)._resolution_materials.has(mock_material)).toBe(false)
    })
  })

  describe('frame_object', () => {
    beforeEach(() => {
      viewer = new Viewer(container, settings)
    })

    it('should frame object in view', () => {
      const test_object = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial())
      test_object.position.set(5, 5, 5)

      const initial_camera_pos = viewer.camera.position.clone()
      viewer.frame_object(test_object)

      // Camera position should have changed
      expect(viewer.camera.position.equals(initial_camera_pos)).toBe(false)
      // Controls target should be at object center
      expect(viewer.controls.target.distanceTo(test_object.position)).toBeLessThan(1)
    })

    it('should respect fit_offset parameter', () => {
      const test_object = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial())

      viewer.frame_object(test_object, 1.0)
      const distance_default = viewer.camera.position.length()

      viewer.frame_object(test_object, 2.0)
      const distance_larger = viewer.camera.position.length()

      expect(distance_larger).toBeGreaterThan(distance_default)
    })
  })

  describe('camera orbit animation', () => {
    beforeEach(() => {
      viewer = new Viewer(container, settings)
    })

    it('should start camera orbit animation', () => {
      viewer.start_camera_orbit_animation(30, true)

      expect((viewer as any).orbit_controller._orbit_animation_id).toBeDefined()
    })

    it('should stop camera orbit animation', () => {
      viewer.start_camera_orbit_animation(30, true)
      viewer.stop_camera_orbit_animation()

      expect((viewer as any).orbit_controller._orbit_animation_id).toBeUndefined()
    })

    it('should schedule orbit restart', () => {
      vi.useFakeTimers()

      viewer.schedule_camera_orbit_restart(1000)
      expect((viewer as any).orbit_controller._orbit_restart_timeout_id).toBeDefined()

      vi.useRealTimers()
    })
  })

  describe('window resize handling', () => {
    beforeEach(() => {
      viewer = new Viewer(container, settings)
    })

    it('should update camera aspect ratio on resize', () => {
      Object.defineProperty(container, 'clientWidth', { value: 1024 })
      Object.defineProperty(container, 'clientHeight', { value: 768 })

      // Trigger resize handler
      ;(viewer as any).onWindowResize()

      expect(viewer.camera.aspect).toBe(1024 / 768)
    })
  })

  describe('dispose', () => {
    it('should clean up resources on dispose', () => {
      viewer = new Viewer(container, settings)
      const remove_event_listener_spy = vi.spyOn(window, 'removeEventListener')

      viewer.dispose()

      expect(remove_event_listener_spy).toHaveBeenCalledWith('resize', expect.any(Function))
      expect((viewer as any).animation_mixers.size).toBe(0)
      expect((viewer as any).animation_callbacks.size).toBe(0)
      expect((viewer as any)._resolution_materials.size).toBe(0)
      expect(container.children.length).toBe(0)

      remove_event_listener_spy.mockRestore()
    })

    it('should stop orbit animation on dispose', () => {
      viewer = new Viewer(container, settings)
      viewer.start_camera_orbit_animation(30)

      viewer.dispose()

      expect((viewer as any).orbit_controller._orbit_animation_id).toBeUndefined()
    })
  })

  describe('EventTarget implementation', () => {
    beforeEach(() => {
      viewer = new Viewer(container, settings)
    })

    afterEach(() => {
      if (viewer) viewer.dispose()
    })

    it('should emit resize event when window resizes', () => {
      const listener = vi.fn()
      viewer.addEventListener('resize', listener)

      // Simulate resize
      Object.defineProperty(container, 'clientWidth', { value: 1024, writable: true })
      Object.defineProperty(container, 'clientHeight', { value: 768, writable: true })
      ;(viewer as any).onWindowResize()

      expect(listener).toHaveBeenCalled()
      const event_detail = listener.mock.calls[0][0].detail
      expect(event_detail.width).toBe(1024)
      expect(event_detail.height).toBe(768)
    })

    it('should emit orbitstart event when user starts orbiting', () => {
      const listener = vi.fn()
      viewer.addEventListener('orbitstart', listener)

      // Simulate orbit start
      viewer.controls.dispatchEvent({ type: 'start' })

      expect(listener).toHaveBeenCalled()
    })

    it('should emit orbitstop event when user stops orbiting', () => {
      const listener = vi.fn()
      viewer.addEventListener('orbitstop', listener)

      // Simulate orbit end
      viewer.controls.dispatchEvent({ type: 'end' })

      expect(listener).toHaveBeenCalled()
    })

    it('should emit camerachange event when camera moves', () => {
      const listener = vi.fn()
      viewer.addEventListener('camerachange', listener)

      // Simulate camera change
      viewer.controls.dispatchEvent({ type: 'change' })

      expect(listener).toHaveBeenCalled()
      const event_detail = listener.mock.calls[0][0].detail
      expect(event_detail.position).toBeDefined()
      expect(event_detail.target).toBeDefined()
    })
  })
})
