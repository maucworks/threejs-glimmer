import * as THREE from "three";
import { SettingsSchema } from "./schema";
import type { SettingsType } from "./types";
import type { AnimationCallback } from "./types";

export class Settings {
  private static instance: Settings;

  private settings: SettingsType;
  private animation_callbacks: Set<AnimationCallback> = new Set();
  private animation_mixers: Set<THREE.AnimationMixer> = new Set();

  private constructor(initial_settings: Partial<SettingsType>) {
    // Validate and set default values
    this.settings = SettingsSchema.parse(initial_settings);
  }

  // Singleton access
  public static use(initial_settings: Partial<SettingsType> = {}): Settings {
    if (!Settings.instance) {
      Settings.instance = new Settings(initial_settings);
    }
    return Settings.instance;
  }

  /*
   * Settings Management
   */
  public get<K extends keyof SettingsType>(key: K): SettingsType[K] {
    return this.settings[key];
  }

  public update(new_settings: Partial<SettingsType>): void {
    // Validate and merge new settings with existing ones
    const updated_settings = SettingsSchema.parse({
      ...this.settings,
      ...new_settings,
    });
    this.settings = updated_settings;
    console.log("Settings updated:", this.settings);
  }

  public export(): string {
    return JSON.stringify(this.settings, null, 2);
  }

  public import(json: string): void {
    try {
      const parsed = JSON.parse(json);
      this.update(parsed);
    } catch (error) {
      console.error("Failed to import settings:", error);
    }
  }
  /*
   * Loads settings from a JSON file at the specified URL.
   * The loaded settings are validated and merged with the existing settings.
   */
  public async load_from_url(url: string): Promise<void> {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(
          `Failed to fetch JSON from URL: ${response.statusText}`,
        );
      }
      const json = await response.json();
      this.update(json); // Validate and merge the new settings
      console.log("Settings loaded successfully from URL:", url);
    } catch (error) {
      console.error("Error loading settings from URL:", error);
    }
  }
  /*
   * Animation Callbacks
   */
  public register_animation_callback(callback: AnimationCallback): void {
    this.animation_callbacks.add(callback);
  }

  public unregister_animation_callback(callback: AnimationCallback): void {
    this.animation_callbacks.delete(callback);
  }

  public execute_animation_callbacks(delta: number): void {
    for (const callback of this.animation_callbacks) {
      callback(delta);
    }
  }

  /*
   * Animation Mixers
   */
  public register_animation_mixer(mixer: THREE.AnimationMixer): void {
    this.animation_mixers.add(mixer);
  }

  public unregister_animation_mixer(mixer: THREE.AnimationMixer): void {
    this.animation_mixers.delete(mixer);
  }

  public update_animation_mixers(delta: number): void {
    for (const mixer of this.animation_mixers) {
      mixer.update(delta);
    }
  }
}
