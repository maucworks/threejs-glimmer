import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ModelManager } from '../model/model_manager'
import { Model } from '../model/model'
import { ModelLoader } from '../model/model_loader'
import { Settings } from '../settings'
import { Viewer } from '../viewer'

// Mock dependencies
vi.mock('../model/model', () => ({
  Model: vi.fn(() => ({
    load: vi.fn(),
    set_color: vi.fn(),
    add_conditional_edges: vi.fn(),
    add_threshold_edges: vi.fn(),
    remove: vi.fn()
  }))
}))

vi.mock('../model/model_loader', () => ({
  ModelLoader: vi.fn(() => ({}))
}))

vi.mock('../utils/log', () => ({
  log: {
    info: vi.fn(),
    error: vi.fn()
  }
}))

describe('ModelManager Error Boundaries', () => {
  let mockViewer: Viewer
  let mockSettings: Settings
  let modelManager: ModelManager
  let mockModels: any[]

  beforeEach(() => {
    vi.clearAllMocks()

    // Create mock models for testing
    mockModels = [
      {
        url: 'model1.glb',
        color: 0xff0000
      },
      {
        url: 'model2.glb',
        conditional_edges: {
          color: 0x00ff00,
          line_width: 2
        }
      }
    ]

    mockViewer = {
      scene: {
        add: vi.fn(),
        remove: vi.fn()
      }
    } as any

    mockSettings = {
      addEventListener: vi.fn(),
      get: vi.fn(() => [])
    } as any

    modelManager = new ModelManager(mockViewer, mockSettings)
  })

  describe('load_model error handling', () => {
    it('should handle model load failures gracefully', async () => {
      // Mock Model constructor to throw error during load
      const mockModel = {
        load: vi.fn().mockRejectedValue(new Error('GLTF loading failed'))
      }
      ;(Model as any).mockImplementation(() => mockModel)

      // Simulate trying to update models with a single model
      await expect(
        (modelManager as any).update_models([{ url: 'failing-model.glb' }])
      ).rejects.toThrow('Failed to update models: Failed to load model from failing-model.glb: GLTF loading failed')

      expect(mockModel.load).toHaveBeenCalled()
    })

    it('should handle model constructor failures', async () => {
      // Mock Model constructor to throw error
      ;(Model as any).mockImplementation(() => {
        throw new Error('Model constructor failed')
      })

      await expect(
        (modelManager as any).update_models([{ url: 'failing-model.glb' }])
      ).rejects.toThrow('Failed to update models: Failed to load model from failing-model.glb: Model constructor failed')
    })

    it('should handle non-Error exceptions in model loading', async () => {
      const mockModel = {
        load: vi.fn().mockRejectedValue('String error message')
      }
      ;(Model as any).mockImplementation(() => mockModel)

      await expect(
        (modelManager as any).update_models([{ url: 'failing-model.glb' }])
      ).rejects.toThrow('Failed to update models: Failed to load model from failing-model.glb: String error message')
    })

    it('should successfully load valid models', async () => {
      const mockModel = {
        load: vi.fn().mockResolvedValue(undefined),
        set_color: vi.fn(),
        add_conditional_edges: vi.fn(),
        add_threshold_edges: vi.fn(),
        remove: vi.fn()
      }
      ;(Model as any).mockImplementation(() => mockModel)

      await expect(
        (modelManager as any).update_models([{ url: 'valid-model.glb' }])
      ).resolves.not.toThrow()

      expect(mockModel.load).toHaveBeenCalled()
      expect(modelManager.models.has('valid-model.glb')).toBe(true)
    })
  })

  describe('update_models error handling', () => {
    it('should handle mixed success and failure scenarios', async () => {
      let callCount = 0
      ;(Model as any).mockImplementation(() => {
        callCount++
        if (callCount === 1) {
          // First model succeeds
          return {
            load: vi.fn().mockResolvedValue(undefined),
            remove: vi.fn()
          }
        } else {
          // Second model fails
          return {
            load: vi.fn().mockRejectedValue(new Error('Second model failed'))
          }
        }
      })

      await expect(
        (modelManager as any).update_models([
          { url: 'good-model.glb' },
          { url: 'bad-model.glb' }
        ])
      ).rejects.toThrow('Failed to update models: Failed to load model from bad-model.glb: Second model failed')
    })

    it('should handle errors in model set operations', async () => {
      // Mock Set.map to throw error (simulating unexpected runtime error)
      const originalModels = mockModels
      const malformedModels = [
        { url: null }, // Invalid model setting
        { url: 'valid.glb' }
      ] as any

      await expect(
        (modelManager as any).update_models(malformedModels)
      ).rejects.toThrow('Failed to update models:')
    })
  })

  describe('dispose method', () => {
    it('should safely dispose all models', () => {
      const mockModel1 = { remove: vi.fn() }
      const mockModel2 = { remove: vi.fn() }

      modelManager.models.set('model1.glb', mockModel1 as any)
      modelManager.models.set('model2.glb', mockModel2 as any)

      expect(() => modelManager.dispose()).not.toThrow()

      expect(mockModel1.remove).toHaveBeenCalled()
      expect(mockModel2.remove).toHaveBeenCalled()
      expect(modelManager.models.size).toBe(0)
    })

    it('should handle models without remove method gracefully', () => {
      const mockModel = {} // Model without remove method

      modelManager.models.set('model.glb', mockModel as any)

      // Should not throw even if model doesn't have remove method
      expect(() => modelManager.dispose()).not.toThrow()
      expect(modelManager.models.size).toBe(0)
    })
  })

  describe('model update and removal', () => {
    it('should update existing model settings without error', () => {
      const mockModel = {
        set_color: vi.fn(),
        add_conditional_edges: vi.fn(),
        add_threshold_edges: vi.fn(),
        remove: vi.fn()
      }

      const modelSettings = {
        url: 'test-model.glb',
        color: 0xff0000,
        conditional_edges: {
          color: 0x00ff00,
          line_width: 2,
          threshold_angle: 45
        }
      }

      expect(() => {
        (modelManager as any).update_model(mockModel, modelSettings)
      }).not.toThrow()

      expect(mockModel.set_color).toHaveBeenCalledWith(0xff0000)
      expect(mockModel.add_conditional_edges).toHaveBeenCalledWith(0x00ff00, 2, 45)
    })

    it('should safely remove models even if they don\'t exist', () => {
      expect(() => {
        (modelManager as any).remove_model('non-existent.glb')
      }).not.toThrow()
    })
  })
})
