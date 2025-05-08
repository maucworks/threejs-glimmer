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
    super() // Initialize EventTarget
    this.settings = SettingsSchema.parse(initial_settings) // Validate and set default values
  }

  // Singleton access
  public static use(initial_settings: Partial<SettingsType> = {}): Settings {
    if (!Settings.instance) {
      Settings.instance = new Settings(initial_settings)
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
