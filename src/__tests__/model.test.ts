import { describe, it, expect, vi, beforeEach } from 'vitest'
import { Model } from '../model/model'
import * as THREE from 'three'

// Mock dependencies
vi.mock('three', () => ({
  Group: vi.fn(() => ({
    name: '',
    visible: true,
    position: { x: 0, y: 0, z: 0, set: vi.fn() },
    rotation: { x: 0, y: 0, z: 0, set: vi.fn() },
    scale: { x: 1, y: 1, z: 1, set: vi.fn() },
    add: vi.fn(),
    remove: vi.fn(),
    traverse: vi.fn(),
  })),
  AnimationMixer: vi.fn(() => ({
    clipAction: vi.fn(() => ({ play: vi.fn() })),
  })),
}))

vi.mock('uuid', () => ({ v4: vi.fn(() => 'mock-uuid') }))
vi.mock('three/examples/jsm/utils/BufferGeometryUtils', () => ({}))
vi.mock('three/examples/jsm/lines/LineSegments2', () => ({ LineSegments2: vi.fn() }))
vi.mock('three/examples/jsm/lines/LineSegmentsGeometry', () => ({ LineSegmentsGeometry: vi.fn() }))
vi.mock('three/examples/jsm/lines/LineMaterial', () => ({ LineMaterial: vi.fn() }))
vi.mock('../components/conditional_lines/conditional_edges_geometry', () => ({ ConditionalEdgesGeometry: vi.fn() }))
vi.mock('../components/conditional_lines/conditional_line_segments_geometry', () => ({
  ConditionalLineSegmentsGeometry: vi.fn(),
}))
vi.mock('../shaders/conditional_edges_shader', () => ({ ConditionalEdgesShader: {} }))
vi.mock('../shaders/conditional_line_material', () => ({ ConditionalLineMaterial: vi.fn() }))

describe('Model Validation Logic', () => {
  let mockViewer: any
  let mockLoader: any
  let mockSettings: any
  let model: Model

  beforeEach(() => {
    vi.clearAllMocks()

    mockViewer = {
      scene: { add: vi.fn(), remove: vi.fn() },
      register_animation_mixer: vi.fn(),
    }

    mockLoader = { load_gltf: vi.fn() }

    mockSettings = { url: 'valid-model.glb' }

    model = new Model(mockViewer, mockLoader, mockSettings)
  })

  describe('load method validation', () => {
    it('should throw error for missing URL', async () => {
      model.settings.url = undefined as any

      await expect(model.load()).rejects.toThrow(
        'Failed to load model: Invalid model URL: URL must be a non-empty string'
      )
    })

    it('should throw error for empty URL', async () => {
      model.settings.url = ''

      await expect(model.load()).rejects.toThrow(
        'Failed to load model: Invalid model URL: URL must be a non-empty string'
      )
    })

    it('should throw error for invalid GLTF data', async () => {
      mockLoader.load_gltf = vi.fn().mockResolvedValue({
        animations: [],
      })

      await expect(model.load()).rejects.toThrow('Failed to load model: Invalid GLTF data: no scene found')
    })

    it('should handle loader errors gracefully', async () => {
      mockLoader.load_gltf = vi.fn().mockRejectedValue(new Error('Network error'))

      await expect(model.load()).rejects.toThrow('Failed to load model: Network error')
    })
  })

  describe('visibility and transform methods', () => {
    it('should set visibility to false', () => {
      model.set_visible(false)
      expect(model.group.visible).toBe(false)
    })

    it('should set visibility to true', () => {
      model.group.visible = false
      model.set_visible(true)
      expect(model.group.visible).toBe(true)
    })

    it('should set position', () => {
      model.set_transform({ position: [1, 2, 3] })
      expect(model.group.position.set).toHaveBeenCalledWith(1, 2, 3)
    })

    it('should set rotation', () => {
      model.set_transform({ rotation: [0.5, 1.0, 1.5] })
      expect(model.group.rotation.set).toHaveBeenCalledWith(0.5, 1.0, 1.5)
    })

    it('should set uniform scale', () => {
      model.set_transform({ scale: 2 })
      expect(model.group.scale.set).toHaveBeenCalledWith(2, 2, 2)
    })

    it('should set non-uniform scale', () => {
      model.set_transform({ scale: [1, 2, 3] })
      expect(model.group.scale.set).toHaveBeenCalledWith(1, 2, 3)
    })

    it('should set multiple transforms at once', () => {
      model.set_transform({
        position: [1, 2, 3],
        rotation: [0.5, 1.0, 1.5],
        scale: 2,
      })
      expect(model.group.position.set).toHaveBeenCalledWith(1, 2, 3)
      expect(model.group.rotation.set).toHaveBeenCalledWith(0.5, 1.0, 1.5)
      expect(model.group.scale.set).toHaveBeenCalledWith(2, 2, 2)
    })

    it('should get transform values', () => {
      // Update the mock values
      Object.assign(model.group.position, { x: 1, y: 2, z: 3 })
      Object.assign(model.group.rotation, { x: 0.5, y: 1.0, z: 1.5 })
      Object.assign(model.group.scale, { x: 2, y: 2, z: 2 })

      const transform = model.get_transform()
      expect(transform).toEqual({
        position: [1, 2, 3],
        rotation: [0.5, 1.0, 1.5],
        scale: [2, 2, 2],
      })
    })
  })
})
