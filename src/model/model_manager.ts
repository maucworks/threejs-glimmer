import * as THREE from 'three'
import { Model } from './model'
import { Settings } from '../settings'
import type { ModelSettingsType } from '../settings/schema'
import { ModelLoader } from './model_loader'
import { Viewer } from '../viewer'
import { log } from '../utils/log'

/**
 * ModelManager - Manages loading, updating, and removing models from the scene
 *
 * Events:
 * - 'loading': Fired when starting to load a model
 *   detail: { url: string }
 * - 'loaded': Fired when a model successfully loads
 *   detail: { url: string, model: Model }
 * - 'modeladded': Fired when a model is added to the scene
 *   detail: { url: string, model: Model }
 * - 'modelremoved': Fired when a model is removed from the scene
 *   detail: { url: string }
 * - 'modelupdated': Fired when a model's settings are updated
 *   detail: { url: string, model: Model }
 * - 'error': Fired when a model operation fails
 *   detail: { error: GlimmerError }
 */
export class ModelManager extends EventTarget {
  // private scene: THREE.Scene
  public ready: Promise<void>
  public models: Map<string, Model> = new Map() // Map to track loaded models by URL
  private loader: ModelLoader
  private viewer: Viewer
  private settings: Settings

  constructor(viewer: Viewer, settings: Settings) {
    super() // EventTarget
    this.viewer = viewer
    this.loader = new ModelLoader()
    // this.scene = viewer.scene
    this.settings = settings

    // Listen for settings updates
    this.settings.addEventListener('update', (event) => {
      const updatedSettings = (event as CustomEvent).detail
      if (updatedSettings.models) {
        this.update_models(updatedSettings.models)
      }
    })
    this.ready = this.init() // Initialize models on construction
  }

  /**
   * Load models from the current settings.
   */
  public async init(): Promise<void> {
    log.info('Initializing ModelManager...')
    const models = this.settings.get('models')
    log.info('Loading models:', models)
    await this.update_models(models)
  }

  /**
   * Update models based on the new settings.models array.
   * This will load new models, update existing ones, and dispose of unused models.
   * @param new_models - The updated array of model settings.
   */
  private async update_models(new_models: ModelSettingsType[]): Promise<void> {
    try {
      const new_model_url = new Set(new_models.map((m) => m.url))
      const current_model_urls = new Set(this.models.keys())

      // Remove models no longer in the settings
      for (const url of current_model_urls) {
        if (!new_model_url.has(url)) {
          this.remove_model(url)
        }
      }
      // Load or update models
      for (const model_settings of new_models) {
        if (!this.models.has(model_settings.url)) {
          // Load new model
          await this.load_model(model_settings)
        } else {
          // Update existing model
          this.update_model(this.models.get(model_settings.url)!, model_settings)
        }
      }
    } catch (error) {
      log.error('Error updating models:', error)
      throw new Error(`Failed to update models: ${error instanceof Error ? error.message : error}`)
    }
  }

  /**
   * Load a single model and add it to the scene.
   * @param model_settings - The settings for the model to load.
   */
  private async load_model(model_settings: ModelSettingsType): Promise<void> {
    try {
      // Emit loading event
      this.dispatchEvent(
        new CustomEvent('loading', {
          detail: { url: model_settings.url },
        })
      )

      const model = new Model(this.viewer, this.loader, model_settings)
      await model.load()
      // Add model to tracking map
      this.models.set(model_settings.url, model)

      // Emit loaded event
      this.dispatchEvent(
        new CustomEvent('loaded', {
          detail: { url: model_settings.url, model },
        })
      )

      // Emit modeladded event
      this.dispatchEvent(
        new CustomEvent('modeladded', {
          detail: { url: model_settings.url, model },
        })
      )
    } catch (error) {
      log.error(`Failed to load model from ${model_settings.url}:`, error)
      throw new Error(
        `Failed to load model from ${model_settings.url}: ${error instanceof Error ? error.message : error}`
      )
    }
  }

  /**
   * Update an existing model with new settings.
   * @param model - The existing model instance.
   * @param settings - The updated settings for the model.
   */
  private update_model(model: Model, settings: ModelSettingsType): void {
    // Update visibility
    if (settings.visible !== undefined) {
      model.set_visible(settings.visible)
    }

    // Update transforms
    if (settings.position || settings.rotation || settings.scale !== undefined) {
      model.set_transform({
        position: settings.position,
        rotation: settings.rotation,
        scale: settings.scale,
      })
    }

    // Update color
    if (settings.color) {
      model.set_color(settings.color)
    }

    // Update conditional edges
    if (settings.conditional_edges) {
      model.add_conditional_edges(
        settings.conditional_edges.color ?? 0x000000,
        settings.conditional_edges.line_width ?? 1,
        settings.conditional_edges.threshold_angle ?? 1
      )
    }

    // Update threshold edges
    if (settings.threshold_edges) {
      model.add_threshold_edges(
        settings.threshold_edges.threshold_angle ?? 60,
        settings.threshold_edges.color ?? 0x000000,
        settings.threshold_edges.line_width ?? 1
      )
    }

    // Emit modelupdated event
    this.dispatchEvent(
      new CustomEvent('modelupdated', {
        detail: { url: settings.url, model },
      })
    )
  }

  /**
   * Remove a model by its URL.
   * @param url - The URL of the model to remove.
   */
  private remove_model(url: string): void {
    const model = this.models.get(url)
    if (model) {
      model.remove()
      this.models.delete(url)

      // Emit modelremoved event
      this.dispatchEvent(
        new CustomEvent('modelremoved', {
          detail: { url },
        })
      )
    }
  }

  public dispose(): void {
    for (const model of this.models.values()) {
      try {
        if (model && typeof model.remove === 'function') {
          model.remove()
        }
      } catch (error) {
        log.error('Error disposing model:', error)
      }
    }
    this.models.clear()
  }
}
