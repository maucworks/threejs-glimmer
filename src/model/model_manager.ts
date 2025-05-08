import * as THREE from 'three'
import { Model } from './model'
import { Settings } from '../settings'
import type { ModelSettingsType } from '../settings/schema'
import { ModelLoader } from './model_loader'
import { Viewer } from '../viewer'

export class ModelManager {
  private scene: THREE.Scene
  private loader: ModelLoader
  private viewer: Viewer
  private settings: Settings
  private models: Map<string, Model> = new Map() // Map to track loaded models by URL

  constructor(viewer: Viewer) {
    this.viewer = viewer
    this.loader = new ModelLoader()
    this.scene = viewer.scene
    this.settings = viewer.settings

    // Listen for settings updates
    this.settings.addEventListener('update', (event) => {
      const updatedSettings = (event as CustomEvent).detail
      if (updatedSettings.models) {
        this.updateModels(updatedSettings.models)
      }
    })
    this.loadModels()
  }

  /**
   * Load models from the current settings.
   */
  public async loadModels(): Promise<void> {
    const models = this.settings.get('models')
    console.log('Loading models:', models)
    await this.updateModels(models)
  }

  /**
   * Update models based on the new settings.models array.
   * This will load new models, update existing ones, and dispose of unused models.
   * @param newModels - The updated array of model settings.
   */
  private async updateModels(newModels: ModelSettingsType[]): Promise<void> {
    const newModelUrls = new Set(newModels.map((m) => m.url))
    const currentModelUrls = new Set(this.models.keys())

    // Remove models no longer in the settings
    for (const url of currentModelUrls) {
      if (!newModelUrls.has(url)) {
        this.removeModel(url)
      }
    }

    // Load or update models
    for (const modelSettings of newModels) {
      if (!this.models.has(modelSettings.url)) {
        // Load new model
        await this.loadModel(modelSettings)
      } else {
        // Update existing model
        this.updateModel(this.models.get(modelSettings.url)!, modelSettings)
      }
    }
  }

  /**
   * Load a single model and add it to the scene.
   * @param modelSettings - The settings for the model to load.
   */
  private async loadModel(modelSettings: ModelSettingsType): Promise<void> {
    const model = new Model(this.scene, this.loader, modelSettings.url)
    await model.load()

    // Apply any additional settings (e.g., edges, color)
    if (modelSettings.color) model.set_color(modelSettings.color)
    if (modelSettings.conditional_edges) {
      model.add_conditional_edges(
        modelSettings.conditional_edges.color ?? 0x000000,
        modelSettings.conditional_edges.line_width ?? 1,
        modelSettings.conditional_edges.threshold_angle ?? 1
      )
    }
    if (modelSettings.threshold_edges) {
      model.add_threshold_edges(
        modelSettings.threshold_edges.threshold_angle ?? 60,
        modelSettings.threshold_edges.color ?? 0x000000,
        modelSettings.threshold_edges.line_width ?? 1
      )
    }
    if (modelSettings.frame_object) {
      this.viewer.frame_object(
        model.group,
        modelSettings.frame_object.fit_offset ?? 1,
        modelSettings.frame_object.height_offset ?? 0
      )
    }
    // Add model to tracking map
    this.models.set(modelSettings.url, model)
    console.log(`Model loaded: ${modelSettings.url}`)
  }

  /**
   * Update an existing model with new settings.
   * @param model - The existing model instance.
   * @param settings - The updated settings for the model.
   */
  private updateModel(model: Model, settings: ModelSettingsType): void {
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

    console.log(`Model updated: ${settings.url}`)
  }

  /**
   * Remove a model by its URL.
   * @param url - The URL of the model to remove.
   */
  private removeModel(url: string): void {
    const model = this.models.get(url)
    if (model) {
      model.remove()
      this.models.delete(url)
      console.log(`Model removed: ${url}`)
    }
  }
}
