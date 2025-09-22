import { Settings } from './settings'
import { Viewer } from './viewer'
import { Sun, Environment } from './environment'
import { ModelManager } from './model'
import { SettingsType } from './settings/schema'

export class Glimmer {
  settings: Settings
  viewer: Viewer
  environment: Environment
  sun: Sun
  model_manager: ModelManager

  constructor(container: HTMLElement, initialSettings: Partial<SettingsType>) {
    // 1. Settings is first
    this.settings = Settings.use(initialSettings)
    // 2. Viewer is next, it needs a container and settings
    this.viewer = new Viewer(container, this.settings)
    // 3. Environment, Sun, ModelManager get only direct dependencies
    this.environment = new Environment(this.viewer, this.settings)
    this.model_manager = new ModelManager(this.viewer, this.settings)
    this.sun = new Sun(this.viewer, this.settings, this.environment, this.model_manager)
    // 4. Now, wire up update events
    this.settings.addEventListener('update', (event) => {
      const detail = (event as CustomEvent).detail
      this.environment.update(detail.environment)
      // Sun handles its own updates via settings listener
      // ModelManager handles its own updates via settings listener
    })
  }

  async initialize() {
    // 1. Load environment
    await this.environment.ready
    // 2. Load models
    await this.model_manager.ready
    // 3. Only now, Sun can fit to scene
    this.sun.update()
  }

  public dispose(): void {
    this.sun?.dispose()
    this.environment?.dispose()
    this.model_manager?.dispose()
    this.viewer?.dispose()
  }
}
