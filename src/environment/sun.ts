import * as THREE from 'three'
import { CSM } from 'three/examples/jsm/csm/CSM.js'
import { Viewer } from '../viewer'
import { Settings } from '../settings'
import { get_max_dim } from '../utils'
import { SunSettingsType } from '../settings/schema'
import { Environment } from './environment'
import { ModelManager } from '../model'
import { solar_position, solar_light } from './solar'
import { log } from '../utils/log'
import {
  SHADOW_BASE_RESOLUTION,
  SHADOW_SCALE_DIVISOR,
  SHADOW_CAMERA_PADDING,
  SHADOW_BIAS,
  SHADOW_NORMAL_BIAS,
  SHADOW_RADIUS,
  SHADOW_BLUR_SAMPLES,
} from '../utils/constants'

export class Sun {
  private viewer: any
  private scene: THREE.Scene
  private settings: Settings
  private sun_settings: SunSettingsType | undefined | undefined
  private model_manager: ModelManager
  public sun: THREE.DirectionalLight | null = null
  private environment: Environment
  private csm: CSM | null = null
  private csm_key: string | null = null
  private csm_callback: ((delta: number) => void) | null = null
  private last_shadow_type: number | null = null
  private models_watched = false

  constructor(viewer: Viewer, settings: Settings, environment: Environment, model_manager: ModelManager) {
    this.viewer = viewer
    this.scene = viewer.scene
    this.settings = settings
    this.environment = environment
    this.model_manager = model_manager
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
        this.teardown_csm()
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
      if (this.sun_settings.csm) {
        // Cascaded shadow maps carry the light: no classic sun needed.
        this.remove_classic_sun()
        this.sync_csm(effective)
      } else {
        this.teardown_csm()
        this.sun_create(overrides ?? undefined) // Or, just sun_fit_shadow() if sun is already created
      }
      this.apply_shadow_config()
      this.watch_model_loads()
      // Keep the sky dome's sun disc aligned with the light in all modes
      // (solar, explicit position, or env-map inference).
      if (this.sun_settings) this.sync_sky(effective.position)
    })
  }

  /**
   * Point the sky dome (and its image-based ambient light) at the same sun
   * the directional light uses, so sky and lighting stay in agreement.
   */
  private sync_sky(position?: [number, number, number]): void {
    if (!position) return
    this.environment.update_sky_environment(new THREE.Vector3(position[0], position[1], position[2]))
  }

  sun_fit_object(fit_object: THREE.Object3D = this.scene) {
    const max_dim = get_max_dim(fit_object)
    let pos = new THREE.Vector3(0, 1, 0).normalize()
    pos = pos.multiplyScalar(max_dim * 2)
    if (this.sun) {
      pos = this.sun.position.clone()
    }
  }

  /**
   * Bounds of the shadow-casting models. The classic shadow rig is fitted to
   * these in meters: target on the scene center, light pulled back far enough
   * that no geometry sits behind the shadow camera (which would silently lose
   * its shadows when the sun swings around an off-center scene).
   */
  private shadow_scene_bounds(): { center: THREE.Vector3; max_dim: number } {
    const box = new THREE.Box3()
    let found = false
    if (this.model_manager) {
      for (const m of this.model_manager.models.values()) {
        if (m.settings.shadow && m.group) {
          box.expandByObject(m.group)
          found = true
        }
      }
    }
    if (!found || box.isEmpty()) {
      return { center: new THREE.Vector3(), max_dim: 100 }
    }
    const size = box.getSize(new THREE.Vector3())
    return {
      center: box.getCenter(new THREE.Vector3()),
      max_dim: Math.max(size.x, size.y, size.z, 1),
    }
  }

  sun_fit_shadow(): void {
    const fit_object = new THREE.Object3D()
    if (!this.model_manager) {
      log.warn('No model manager found.')
      return
    }
    for (const m of this.model_manager.models.values()) {
      // console.log('Fitting shadow to model object:', m)
      if (m.settings.shadow) {
        // console.log('This object has shadow, adding object to fit_object:', m)
        fit_object.add(m.group.clone()) // Clone to avoid modifying original model
      }
    }
    if (fit_object.children.length === 0) {
      log.warn('No models with shadows found to fit shadow map.')
      // return
    }
    log.debug('Models in fit_object:', fit_object)
    const max_dim = get_max_dim(fit_object)
    // console.log('Max dimension for shadow fit:', max_dim)

    // Calculate and set shadow map size
    const baseResolution = SHADOW_BASE_RESOLUTION
    const scaleFactor = Math.ceil(max_dim / SHADOW_SCALE_DIVISOR) // Adjust divisor for sensitivity
    const mapSize = Math.min(
      Math.pow(2, Math.ceil(Math.log2(baseResolution * scaleFactor))),
      this.viewer.renderer.capabilities.maxTextureSize // Ensure it's within the device limit
    )
    log.debug('Shadow map size:', mapSize)
    if (this.sun) {
      this.sun.shadow.mapSize.width = mapSize
      this.sun.shadow.mapSize.height = mapSize
      // Configure shadow camera frustum
      const padding = SHADOW_CAMERA_PADDING // Extra padding for coverage
      this.sun.shadow.camera.left = -(max_dim / 2 + padding)
      this.sun.shadow.camera.right = max_dim / 2 + padding
      this.sun.shadow.camera.top = max_dim / 2 + padding
      this.sun.shadow.camera.bottom = -(max_dim / 2 + padding)
      this.sun.shadow.camera.near = 0.1
      this.sun.shadow.camera.far = max_dim * 2 // Extend far enough to cover the scene
      // Configure shadow bias and other shadow settings
      this.sun.shadow.bias = SHADOW_BIAS // Adjust to avoid shadow acne
      this.sun.shadow.normalBias = SHADOW_NORMAL_BIAS // World-unit offset; the meter-scale acne cure
      this.sun.shadow.radius = SHADOW_RADIUS
      this.sun.shadow.blurSamples = SHADOW_BLUR_SAMPLES // For VSMShadowMap only
      log.info(`Recreated sun with shadow map size: ${mapSize}x${mapSize}`)
    }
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

  sun_create(overrides?: { position?: [number, number, number]; intensity?: number; color?: number }): void {
    if (!this.sun_settings) return

    // Remove the existing sun from the scene (if it exists)
    if (this.sun) {
      this.scene.remove(this.sun)
      if (this.sun.target) this.scene.remove(this.sun.target)
      this.sun.dispose()
      this.sun = null
    }
    // Create a new sun (DirectionalLight)
    const color = overrides?.color ?? this.sun_settings.color
    const intensity = overrides?.intensity ?? this.sun_settings.intensity
    this.sun = new THREE.DirectionalLight(color, intensity)
    const configured = new THREE.Vector3(...(overrides?.position ?? this.sun_settings.position))
    const direction = configured.clone().normalize()
    if (this.sun_settings.shadow) {
      this.viewer.renderer.shadowMap.enabled = true
      this.viewer.renderer.shadowMap.type = THREE.PCFSoftShadowMap
      this.sun.castShadow = true
      this.sun_fit_shadow()
      // Anchor the shadow rig to the scene: target on the scene center and
      // the light pulled back past the scene extent, so no geometry sits
      // behind the shadow camera (which would silently lose its shadows).
      const { center, max_dim } = this.shadow_scene_bounds()
      const distance = Math.max(configured.length(), max_dim)
      this.sun.target.position.copy(center)
      this.scene.add(this.sun.target)
      this.sun.position.copy(center).addScaledVector(direction, distance)
      this.sun.shadow.camera.far = distance + max_dim
      this.sun.shadow.camera.updateProjectionMatrix()
    } else {
      this.sun.position.copy(configured)
    }
    // Add the new sun to the scene
    this.scene.add(this.sun)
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
    const renderer = this.viewer.renderer
    const t = this.sun_settings?.shadow_type
    if (t) {
      const mapped =
        t === 'basic'
          ? THREE.BasicShadowMap
          : t === 'pcf'
            ? THREE.PCFShadowMap
            : t === 'pcfsoft'
              ? THREE.PCFSoftShadowMap
              : THREE.VSMShadowMap
      if (this.last_shadow_type !== null && this.last_shadow_type !== mapped) {
        this.refresh_materials()
      }
      renderer.shadowMap.type = mapped
      this.last_shadow_type = mapped
    }
    const frozen = this.sun_settings?.shadow_frozen ?? false
    renderer.shadowMap.autoUpdate = !frozen
    if (frozen) renderer.shadowMap.needsUpdate = true
  }

  /** Re-render frozen maps after sun, model, or visibility changes. */
  private refresh_frozen_maps(): void {
    if (this.sun_settings?.shadow_frozen) {
      this.viewer.renderer.shadowMap.needsUpdate = true
    }
  }

  /** Mark lit built-in materials for recompile (e.g. after a shadow-type switch). */
  private refresh_materials(): void {
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh
      if (!mesh.isMesh) return
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const mat of mats) {
        if (!mat) continue
        const m = mat as THREE.Material
        const is_lit =
          (m as THREE.MeshStandardMaterial).isMeshStandardMaterial ||
          (m as THREE.MeshLambertMaterial).isMeshLambertMaterial ||
          (m as THREE.MeshPhongMaterial).isMeshPhongMaterial
        if (is_lit) m.needsUpdate = true
      }
    })
  }
  /**
   * Remove the classic single-light sun (used when CSM carries the light).
   */
  private remove_classic_sun(): void {
    if (this.sun) {
      this.scene.remove(this.sun)
      if (this.sun.target) this.scene.remove(this.sun.target)
      this.sun.dispose?.()
      this.sun = null
    }
  }

  /**
   * Create or update the cascaded shadow map rig. The CSM owns one
   * directional light per cascade; direction, intensity and color follow the
   * effective sun, and the rig is refreshed every frame via the viewer loop.
   * Recreated only when the cascade configuration itself changes.
   */
  private resolve_csm_range(): number {
    const configured = this.sun_settings!.csm!.max_far
    if (configured > 0) return configured
    const box = new THREE.Box3()
    let found = false
    this.model_manager.models.forEach((m) => {
      if (m.group) {
        box.expandByObject(m.group)
        found = true
      }
    })
    if (!found || box.isEmpty()) return 1000
    const size = box.getSize(new THREE.Vector3())
    const max_dim = Math.max(size.x, size.y, size.z)
    const fitted = Math.min(6000, Math.max(100, max_dim * 3))
    log.debug(`CSM range auto-fitted to scene: ${fitted.toFixed(0)} m (model extent ${max_dim.toFixed(0)} m)`)
    return fitted
  }

  private sync_csm(effective: { position: [number, number, number]; intensity: number; color: number }): void {
    const csm_settings = this.sun_settings!.csm!
    const range = this.resolve_csm_range()
    const key = JSON.stringify({ ...csm_settings, max_far: range })
    // CSM lightDirection is the direction light travels (sun -> scene),
    // i.e. the opposite of the scene -> sun position vector.
    const travel = new THREE.Vector3(-effective.position[0], -effective.position[1], -effective.position[2]).normalize()

    if (!this.csm || this.csm_key !== key) {
      this.teardown_csm()
      // CSM renders real shadow maps: the renderer must have them enabled.
      // (The classic sun path does this in sun_create, which CSM skips.)
      this.viewer.renderer.shadowMap.enabled = true
      this.viewer.renderer.shadowMap.type = THREE.PCFSoftShadowMap
      this.csm = new CSM({
        camera: this.viewer.camera,
        parent: this.scene,
        cascades: csm_settings.cascades,
        maxFar: range,
        mode: csm_settings.split_mode,
        shadowMapSize: csm_settings.shadow_map_size,
        shadowBias: csm_settings.shadow_bias,
        lightDirection: travel.clone(),
        lightIntensity: effective.intensity,
        lightNear: 1,
        lightFar: range,
      })
      // Blend cascade boundaries so no hard transition lines stay visible.
      this.csm.fade = true
      this.csm.lights.forEach((light) => {
        light.color.set(effective.color)
        light.intensity = effective.intensity
        light.shadow.normalBias = csm_settings.shadow_normal_bias
        if (this.sun_settings?.shadow_type === 'vsm') {
          light.shadow.radius = SHADOW_RADIUS
          light.shadow.blurSamples = SHADOW_BLUR_SAMPLES
        }
      })
      this.csm_callback = () => {
        this.csm?.update()
      }
      this.viewer.register_animation_callback(this.csm_callback)
      this.csm_key = key
      this.watch_model_loads()
    } else {
      this.csm.lightDirection.copy(travel)
      this.csm.lightIntensity = effective.intensity
      this.csm.lights.forEach((light) => {
        light.color.set(effective.color)
        light.intensity = effective.intensity
        light.shadow.normalBias = csm_settings.shadow_normal_bias
        if (this.sun_settings?.shadow_type === 'vsm') {
          light.shadow.radius = SHADOW_RADIUS
          light.shadow.blurSamples = SHADOW_BLUR_SAMPLES
        }
      })
    }
    this.setup_csm_materials()
  }

  /**
   * CSM only affects materials explicitly registered via setupMaterial.
   * Walk the scene and register every lit built-in material (re-run when
   * models load later). Custom ShaderMaterials are left alone.
   */
  private setup_csm_materials(): void {
    if (!this.csm || !this.csm_key) return
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh
      if (!mesh.isMesh) return
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const mat of mats) {
        if (!mat) continue
        const m = mat as THREE.Material
        const is_lit =
          (m as THREE.MeshStandardMaterial).isMeshStandardMaterial ||
          (m as THREE.MeshLambertMaterial).isMeshLambertMaterial ||
          (m as THREE.MeshPhongMaterial).isMeshPhongMaterial
        if (!is_lit) continue
        if ((m.userData as any).csm_setup_key === this.csm_key) continue
        this.csm!.setupMaterial(m)
        ;(m.userData as any).csm_setup_key = this.csm_key
        m.needsUpdate = true
      }
    })
  }

  /** Keep the shadow rig in sync with scene changes (late models, edits). */
  private watch_model_loads(): void {
    if (this.models_watched) return
    this.models_watched = true
    const refresh = () => {
      this.setup_csm_materials()
      this.refresh_frozen_maps()
    }
    for (const type of ['loaded', 'modeladded', 'modelupdated', 'modelremoved'] as const) {
      this.model_manager.addEventListener(type, refresh)
    }
  }

  private teardown_csm(): void {
    if (this.csm_callback) {
      this.viewer.unregister_animation_callback(this.csm_callback)
      this.csm_callback = null
    }
    if (this.csm) {
      this.csm.remove()
      this.csm.dispose()
      this.csm = null
    }
    this.csm_key = null
  }

  public dispose(): void {
    this.teardown_csm()
    this.remove_classic_sun()
  }
}
