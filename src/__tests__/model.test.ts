import { describe, it, expect, vi, beforeEach } from 'vitest'
import { Model } from '../model/model'

// Mock dependencies
vi.mock('three', () => ({
  Group: vi.fn(() => ({
    name: '',
    add: vi.fn(),
    remove: vi.fn(),
    traverse: vi.fn()
  })),
  AnimationMixer: vi.fn(() => ({
    clipAction: vi.fn(() => ({ play: vi.fn() }))
  }))
}))

vi.mock('uuid', () => ({ v4: vi.fn(() => 'mock-uuid') }))
vi.mock('three/examples/jsm/utils/BufferGeometryUtils', () => ({}))
vi.mock('three/examples/jsm/lines/LineSegments2', () => ({ LineSegments2: vi.fn() }))
vi.mock('three/examples/jsm/lines/LineSegmentsGeometry', () => ({ LineSegmentsGeometry: vi.fn() }))
vi.mock('three/examples/jsm/lines/LineMaterial', () => ({ LineMaterial: vi.fn() }))
vi.mock('../components/conditional_lines/conditional_edges_geometry', () => ({ ConditionalEdgesGeometry: vi.fn() }))
vi.mock('../components/conditional_lines/conditional_line_segments_geometry', () => ({ ConditionalLineSegmentsGeometry: vi.fn() }))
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
      register_animation_mixer: vi.fn()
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
        animations: []
      })

      await expect(model.load()).rejects.toThrow(
        'Failed to load model: Invalid GLTF data: no scene found'
      )
    })

    it('should handle loader errors gracefully', async () => {
      mockLoader.load_gltf = vi.fn().mockRejectedValue(new Error('Network error'))

      await expect(model.load()).rejects.toThrow(
        'Failed to load model: Network error'
      )
    })
  })
})
