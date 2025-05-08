// import * as THREE from 'three'
import { SettingsSchema } from './schema'
import type { SettingsType } from './types'

/**
 * Settings singleton with event-based updates.
 */
export class Settings extends EventTarget {
  private static instance: Settings

  private settings: SettingsType

  private constructor(initial_settings: Partial<SettingsType>) {
    console.log('Creating Settings instance', initial_settings)
    super() // Initialize EventTarget

    try {
      // Extract the schema's default values
      const defaults = SettingsSchema.parse({})

      // Manually merge defaults with initial_settings
      const merged_settings = {
        ...defaults, // Start with the schema defaults
        ...initial_settings, // Override with user-provided settings
        environment: {
          ...defaults.environment, // Ensure nested defaults are preserved
          ...(initial_settings.environment || {}), // Merge environment settings
        },
        models: initial_settings.models || defaults.models, // Use models or default to empty array
      }
      console.log('Merged settings:', merged_settings)
      // Validate the merged settings
      this.settings = SettingsSchema.parse(merged_settings)

      console.log('Settings initialized:', this.settings)
    } catch (error) {
      console.error('Error initializing settings:', error)
      throw error // Re-throw for visibility
    }
    console.log('Settings initialized:', this.settings)
  }

  // private constructor(initial_settings: Partial<SettingsType>) {
  //   super() // Initialize EventTarget

  //   try {
  //     // Merge initial settings with defaults from SettingsSchema
  //     const merged_settings = {
  //       ...SettingsSchema.parse({}), // Extract defaults
  //       ...initial_settings, // Merge user-supplied settings
  //     }

  //     // Validate merged settings
  //     this.settings = SettingsSchema.parse(merged_settings)

  //     console.log('Settings initialized:', this.settings)
  //   } catch (error) {
  //     console.error('Error initializing settings:', error)
  //     throw error // Re-throw the error after logging
  //   }
  // }

  // Singleton access
  public static use(initial_settings: Partial<SettingsType> = {}): Settings {
    if (!Settings.instance) {
      Settings.instance = new Settings(initial_settings)
    } else {
      Settings.instance.update(initial_settings) // Merge new settings into the existing instance
    }
    return Settings.instance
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
    })

    this.settings = updated_settings
    console.log('Settings updated:', this.settings)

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
      console.error('Failed to import settings:', error)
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
      console.log('Settings loaded successfully from URL:', url)
    } catch (error) {
      console.error('Error loading settings from URL:', error)
    }
  }
}
