// import * as THREE from 'three'
import { SettingsSchema, type SettingsType } from './schema'
import { log } from '../utils/log'

/**
 * Settings singleton with event-based updates.
 */
export class Settings extends EventTarget {
  private static instance: Settings

  private settings: SettingsType

  private constructor(initial_settings: Partial<SettingsType>) {
    super()

    try {
      const defaults = SettingsSchema.parse({})

      const merged_settings = {
        ...defaults,
        ...initial_settings,
        environment: {
          ...defaults.environment,
          ...(initial_settings.environment || {}),
        },
        models: initial_settings.models || defaults.models,
      }
      
      this.settings = SettingsSchema.parse(merged_settings)

      log.info('Settings initialized:', this.settings)
    } catch (error) {
      log.error('Error initializing settings:', error)
      throw error
    }
  }

  // Singleton access
  public static use(initial_settings: Partial<SettingsType> = {}): Settings {
    if (!Settings.instance) {
      Settings.instance = new Settings(initial_settings)
    } else {
      Settings.instance.update(initial_settings) // Merge new settings into the existing instance
    }
    return Settings.instance
  }

  /**
   * Reset the singleton instance (primarily for testing)
   * WARNING: This will invalidate all existing references to the Settings instance
   */
  public static reset(): void {
    if (Settings.instance) {
      // Clear any event listeners by creating a new instance internally
      Settings.instance = undefined as any
    }
  }
  /*
   * Settings Management
   */
  public get<K extends keyof SettingsType>(key: K): SettingsType[K] {
    return this.settings[key]
  }

  public update(new_settings: Partial<SettingsType>): void {
    const updated_settings = SettingsSchema.parse({
      ...this.settings,
      ...new_settings,
      environment: {
        ...this.settings.environment,
        ...(new_settings.environment || {}),
      },
      models: new_settings.models !== undefined ? new_settings.models : this.settings.models,
    })

    this.settings = updated_settings
    log.info('Settings updated:', this.settings)

    // Dispatch an update event
    const event = new CustomEvent('update', { detail: this.settings })
    this.dispatchEvent(event) // Notify listeners
  }

  public export(): string {
    return JSON.stringify(this.settings, null, 2)
  }

  public import(json: string): void {
    try {
      const parsed = JSON.parse(json)
      this.update(parsed)
    } catch (error) {
      log.error('Failed to import settings:', error)
    }
  }

  public async load_from_url(url: string): Promise<void> {
    try {
      const response = await fetch(url)
      if (!response.ok) {
        throw new Error(`Failed to fetch JSON from URL: ${response.statusText}`)
      }
      const json = await response.json()
      this.update(json)
      log.info('Settings loaded successfully from URL:', url)
    } catch (error) {
      log.error('Error loading settings from URL:', error)
    }
  }
}
