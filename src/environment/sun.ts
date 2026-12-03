import * as THREE from 'three'
import { Viewer } from '../viewer'
import { Settings } from '../settings'
import { SunSettingsType } from '../settings/schema'
import { Environment } from './environment'
import { ModelManager } from '../model'
import { solar_position, solar_light } from './solar'
import { log } from '../utils/log'
import { ClassicShadowRig } from './shadow/classic_rig'
import { CsmShadowRig } from './shadow/csm_rig'
import { map_shadow_type, refresh_frozen_maps } from './shadow/utils'
import { refresh_materials, type ShadowRig, type ShadowRigContext } from './shadow/types'

export class Sun {
  private viewer: any
  private scene: THREE.Scene
  private settings: Settings
  private sun_settings: SunSettingsType | undefined
  private model_manager: ModelManager
  public sun: THREE.DirectionalLight | null = null
  private environment: Environment
  private rig: ShadowRig | null = null
  private rig_ctx: ShadowRigContext
  private last_shadow_type: number | null = null
  private models_watched = false

  constructor(viewer: Viewer, settings: Settings, environment: Environment, model_manager: ModelManager) {
    this.viewer = viewer
    this.scene = viewer.scene
    this.settings = settings
    this.environment = environment
    this.model_manager = model_manager
    this.rig_ctx = {
      scene: this.scene,
      camera: this.viewer.camera,
      renderer: this.viewer.renderer,
      settings: this.settings,
      model_manager: this.model_manager,
      register_animation_callback: (callback) => this.viewer.register_animation_callback(callback),
      unregister_animation_callback: (callback) => this.viewer.unregister_animation_callback(callback),
    }
    this.sun_settings = this.settings.get('environment').sun
    this.settings.addEventListener('update', (event: Event) => {
      const newSettings = (event as CustomEvent).detail
      this.sun_settings = newSettings.environment.sun
      this.update()
    })
    this.settings.addEventListener('environmentTextureLoaded', (event: Event) => {
      const texture = (event as CustomEvent).detail.texture
      this.environment!.texture = texture
      if (this.sun && this.sun_settings) {
        // Only re-infer when the loaded texture carries usable pixel data.
        const pos = this._infer_sun_position_from_env_map()
        if (pos) {
          log.debug('Texture loaded event call; inferred Sun position from env map:', pos)
          this.sun_settings.position = [pos.x, pos.y, pos.z]
          this.update()
        }
      }
    })
    this.update()
  }

  update(): void {
    if (!this.sun_settings) {
      // If sun settings are not provided, remove the sun
      if (this.sun) {
        this.scene.remove(this.sun)
        this.sun = null
      }
      return
    }
    // In the Sun constructor or ModelManager event:
    this.model_manager.ready.then(() => {
      if (!this.sun_settings) {
        this.set_rig(null)
        return
      }
      // Algorithmic sun wins over everything: location + time fully
      // determine position, intensity and color (without touching settings).
      const overrides = this.apply_solar()
      if (!overrides) {
        // Only infer from the env map when one is actually loaded.
        // Without a texture there is nothing to infer from, so keep the
        // configured position instead of resetting it to straight above.
        const pos = this._infer_sun_position_from_env_map()
        if (pos) {
          log.debug('Inferred Sun position from env map:', pos)
          this.sun_settings.position = [pos.x, pos.y, pos.z]
        }
      }
      const effective = overrides ?? {
        position: this.sun_settings.position,
        intensity: this.sun_settings.intensity,
        color: this.sun_settings.color,
      }
      this.ensure_rig(!!this.sun_settings.csm)
      this.rig!.update(effective)
      // Mirror the active single light for legacy readers (null in CSM mode).
      this.sun = this.rig?.light ?? null
      this.apply_shadow_config()
      this.watch_model_loads()
      // Keep the sky dome's sun disc aligned with the light in all modes
      // (solar, explicit position, or env-map inference).
      if (this.sun_settings) this.sync_sky(effective.position)
    })
  }

  /** Swap the shadow backend (classic vs CSM), disposing the previous one. */
  private ensure_rig(want_csm: boolean): void {
    const is_csm = this.rig instanceof CsmShadowRig
    if (this.rig && is_csm === want_csm) return
    this.set_rig(want_csm ? new CsmShadowRig(this.rig_ctx) : new ClassicShadowRig(this.rig_ctx))
  }

  private set_rig(rig: ShadowRig | null): void {
    this.rig?.dispose()
    this.rig = rig
    this.sun = this.rig?.light ?? null
  }

  /**
   * Point the sky dome (and its image-based ambient light) at the same sun
   * the directional light uses, so sky and lighting stay in agreement.
   */
  private sync_sky(position?: [number, number, number]): void {
    if (!position) return
    this.environment.update_sky_environment(new THREE.Vector3(position[0], position[1], position[2]))
  }

  /**
   * Resolve the algorithmic sun: true solar position for the configured
   * location and moment, with elevation-based intensity and color.
   * Computed fresh on every update — never written back to settings,
   * so repeated updates cannot drift.
   */
  private resolve_solar(): { position: [number, number, number]; intensity: number; color: number } {
    const solar = this.sun_settings!.solar!
    const pos = solar_position(solar.latitude, solar.longitude, new Date(solar.datetime))
    const light = solar_light(pos.altitude_deg, this.sun_settings!.intensity, this.sun_settings!.color)
    const dir = pos.direction.multiplyScalar(100)
    let hex = 0x000000
    if (light.intensity > 0) {
      hex = Number(`0x${light.color.getHexString()}`)
    }
    log.debug(
      `Solar sun: lat ${solar.latitude}, lon ${solar.longitude}, alt ${pos.altitude_deg.toFixed(1)}°, az ${pos.azimuth_deg.toFixed(1)}°`
    )
    return { position: [dir.x, dir.y, dir.z], intensity: light.intensity, color: hex }
  }

  private apply_solar(): { position: [number, number, number]; intensity: number; color: number } | undefined {
    if (!this.sun_settings?.solar) return undefined
    try {
      return this.resolve_solar()
    } catch (error) {
      log.warn('Failed to resolve solar sun, falling back to configured values:', error)
      return undefined
    }
  }

  private _infer_sun_position_from_env_map(): THREE.Vector3 | null {
    // const texture = this.env_map as THREE.Texture;
    // console.log("texture:", texture);
    // if (!texture || !texture.image || !texture.image.data) {
    // console.warn("Scene background is not a valid environment map texture.");
    // return new THREE.Vector3(0, 1, 0).normalize(); // Default fallback direction
    // }
    if (!this.environment) {
      log.warn('No environment map available.')
      return null
    }
    const env_texture = this.environment.texture as THREE.Texture | null
    const env_image = env_texture?.image as { width?: number; height?: number; data?: ArrayLike<number> } | undefined
    if (!env_image || !env_image.width || !env_image.height || !env_image.data) {
      log.warn('No environment map texture found.')
      return null
    }
    const width = env_image.width
    const height = env_image.height
    const data = env_image.data // Float32Array with RGBE format
    let maxLuminance = 0
    const brightestPixels: { x: number; y: number }[] = []
    // Iterate through all pixels to find the brightest ones
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
      if (luminance > maxLuminance) {
        maxLuminance = luminance
        brightestPixels.length = 0 // Clear the array as we found a new max
        const pixelIndex = i / 4
        brightestPixels.push({
          x: pixelIndex % width,
          y: Math.floor(pixelIndex / width),
        })
      } else if (luminance === maxLuminance) {
        const pixelIndex = i / 4
        brightestPixels.push({
          x: pixelIndex % width,
          y: Math.floor(pixelIndex / width),
        })
      }
    }
    // Average the positions of all brightest pixels
    let avgX = 0
    let avgY = 0
    brightestPixels.forEach((pixel) => {
      avgX += pixel.x
      avgY += pixel.y
    })
    avgX /= brightestPixels.length
    avgY /= brightestPixels.length
    // Convert average pixel coordinates to spherical coordinates
    let phi = (avgX / width) * 2 * Math.PI // longitude [0, 2π]
    phi = (phi + Math.PI) % (2 * Math.PI)
    const theta = (avgY / height) * Math.PI // latitude [0, π]
    // Convert spherical to Cartesian coordinates
    // No need to invert because this is the position on the unit sphere
    const position = new THREE.Vector3(
      Math.sin(theta) * Math.cos(phi), // x
      Math.cos(theta), // y (up)
      Math.sin(theta) * Math.sin(phi) // z
    )
    position.normalize() // Ensure the vector is a unit vector
    return position.multiplyScalar(100) // Scale to a reasonable distance
  }

  /**
   * Apply the configured shadow algorithm (VSM blurs acne away but can leak
   * through thin geometry) and the frozen-maps mode. Changing algorithm
   * recompiles lit materials once; runs on every sun (re)build.
   */
  private apply_shadow_config(): void {
    const mapped = map_shadow_type(this.sun_settings?.shadow_type)
    if (mapped !== null) {
      if (this.last_shadow_type !== null && this.last_shadow_type !== mapped) {
        refresh_materials(this.scene)
      }
      this.viewer.renderer.shadowMap.type = mapped
      this.last_shadow_type = mapped
    }
    refresh_frozen_maps(this.viewer.renderer, this.sun_settings?.shadow_frozen ?? false)
  }

  /** Keep the shadow rig in sync with scene changes (late models, edits). */
  private watch_model_loads(): void {
    if (this.models_watched) return
    this.models_watched = true
    const refresh = () => {
      this.rig?.on_scene_changed()
      refresh_frozen_maps(this.viewer.renderer, this.sun_settings?.shadow_frozen ?? false)
    }
    for (const type of ['loaded', 'modeladded', 'modelupdated', 'modelremoved'] as const) {
      this.model_manager.addEventListener(type, refresh)
    }
  }

  public dispose(): void {
    this.set_rig(null)
  }
}
