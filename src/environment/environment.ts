import * as THREE from 'three'
import { Sun } from './sun'
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader'
import { UltraHDRLoader } from 'three/examples/jsm/loaders/UltraHDRLoader'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

import { Settings } from '../settings'
import { Viewer } from '../viewer'
import { log } from '../utils/log'
import { GlimmerError, ERROR_CODES } from '../utils/error'

/** Dispose three.js resources defensively (mocks and partial objects be damned). */
function safe_dispose(resource: unknown): void {
  const disposable = resource as { dispose?: unknown }
  if (disposable && typeof disposable.dispose === 'function') {
    ;(disposable.dispose as () => void)()
  }
}

/**
 * Environment manages scene backgrounds and lighting.
 *
 * Events:
 * - 'loading': Fired when starting to load HDR/environment
 *   detail: { type: string, url?: string }
 * - 'loaded': Fired when environment successfully loaded
 *   detail: { type: string, url?: string, texture?: THREE.Texture }
 * - 'error': Fired when environment loading fails
 *   detail: { error: GlimmerError }
 */
export class Environment extends EventTarget {
  private settings: Settings
  private renderer: THREE.WebGLRenderer
  private scene: THREE.Scene
  private viewer: Viewer
  public ready: Promise<void>
  public texture: THREE.Texture | null = null
  public ambient: THREE.AmbientLight | null = null
  public room: RoomEnvironment | null = null
  public env_map: THREE.Texture | null = null
  public sky: Sky | null = null
  public Sun: Sun | null = null
  private sky_pmrem: THREE.PMREMGenerator | null = null
  private sky_env_rt: THREE.WebGLRenderTarget | null = null
  private last_sky_dir: THREE.Vector3 | null = null

  constructor(viewer: Viewer, settings: Settings) {
    super() // EventTarget

    this.viewer = viewer
    this.settings = settings
    this.renderer = viewer.renderer
    this.scene = viewer.scene
    // Listen for settings updates
    this.settings.addEventListener('update', (event: Event) => {
      const newSettings = (event as CustomEvent).detail
      this.update(newSettings.environment)
    })
    // Initial setup
    this.ready = this.update(this.settings.get('environment'))
  }

  async update(environment_settings: { type: string; url?: string }): Promise<void> {
    log.info('Updating environment settings:', environment_settings)
    const { type, url } = environment_settings

    // Emit loading event
    this.dispatchEvent(
      new CustomEvent('loading', {
        detail: { type, url },
      })
    )

    try {
      if (type === 'hdr' || type === 'ultra') {
        this.clear_environment()
        if (!url) return
        await this.set_hdr_environment(url, type === 'ultra')
      } else if (type === 'sky') {
        this.clear_environment()
        this.set_sky_environment()
      } else if (type === 'room') {
        this.clear_environment()
        this.set_room_environment()
      } else if (type === 'none') {
        this.clear_environment()
        this.set_color_environment()
      } else {
        this.clear_environment()
      }

      // Emit loaded event on success
      this.dispatchEvent(
        new CustomEvent('loaded', {
          detail: { type, url },
        })
      )
    } catch (error) {
      log.error('Error updating environment:', error)
      this.clear_environment()
      this.set_color_environment()

      const glimmer_error = new GlimmerError(
        `Failed to update environment: ${error instanceof Error ? error.message : error}`,
        'Environment',
        ERROR_CODES.ENVIRONMENT_UPDATE_FAILED,
        { type, url, error }
      )

      // Emit error event
      this.dispatchEvent(
        new CustomEvent('error', {
          detail: { error: glimmer_error },
        })
      )

      throw glimmer_error
    }
  }

  clear_environment(): void {
    this.scene.background = null
    this.scene.environment = null
    this.sky = null
    this.texture = null
    this.last_sky_dir = null
    if (this.sky_env_rt) {
      safe_dispose(this.sky_env_rt)
      this.sky_env_rt = null
    }
  }

  set_sky_environment(): void {
    const sky = new Sky()
    sky.scale.setScalar(450000)
    const phi = THREE.MathUtils.degToRad(90)
    const theta = THREE.MathUtils.degToRad(180)
    const sunPosition = new THREE.Vector3().setFromSphericalCoords(1, phi, theta)
    sky.material.uniforms.sunPosition.value = sunPosition
    this.sky = sky
    this.scene.add(this.sky)
    this.update_sky_environment(sunPosition)
  }

  /**
   * Point the sky dome's sun disc at the given direction and rebuild the
   * image-based ambient light (scene.environment) from the sky, so both the
   * visible sky and the ambient light follow the sun. Skips the rebuild when
   * the direction barely changed (e.g. during slider drags).
   */
  update_sky_environment(sun_direction: THREE.Vector3): void {
    if (!this.sky) return
    try {
      // Normalize defensively: this runs on real Vector3s in production but
      // must never throw (e.g. under test doubles or exotic inputs).
      const raw = sun_direction as unknown as { x?: number; y?: number; z?: number }
      const len = Math.hypot(raw?.x ?? 0, raw?.y ?? 1, raw?.z ?? 0) || 1
      const dir = new THREE.Vector3((raw?.x ?? 0) / len, (raw?.y ?? 1) / len, (raw?.z ?? 0) / len)
      if (this.last_sky_dir && this.last_sky_dir.angleTo(dir) < THREE.MathUtils.degToRad(0.5)) {
        return
      }
      this.last_sky_dir = dir.clone()
      const sky_uniforms = (this.sky.material as THREE.ShaderMaterial).uniforms
      sky_uniforms.sunPosition.value.copy(dir)

      // Render the sky (sun included) into a PMREM env map: the whole scene's
      // ambient light then matches the sky instead of needing manual fill lights.
      const probe = new Sky()
      probe.scale.setScalar(100)
      const probe_uniforms = (probe.material as THREE.ShaderMaterial).uniforms
      probe_uniforms.sunPosition.value.copy(dir)
      probe_uniforms.turbidity.value = sky_uniforms.turbidity.value
      probe_uniforms.rayleigh.value = sky_uniforms.rayleigh.value
      probe.updateMatrixWorld(true)

      const probe_scene = new THREE.Scene()
      probe_scene.add(probe)
      if (!this.sky_pmrem) this.sky_pmrem = new THREE.PMREMGenerator(this.renderer)
      const rt = this.sky_pmrem.fromScene(probe_scene, 0, 0.1, 500)
      if (this.sky_env_rt) safe_dispose(this.sky_env_rt)
      this.sky_env_rt = rt
      this.scene.environment = rt.texture
      // The sky IBL is only meant as fill next to the directional sun.
      // At full strength it doubles the midday light and blows out the scene.
      this.scene.environmentIntensity = 0.4

      probe_scene.remove(probe)
      probe.geometry.dispose()
      ;(probe.material as THREE.Material).dispose()
    } catch (error) {
      log.warn('Skipping sky environment rebuild:', error)
    }
  }

  set_room_environment(): void {
    const environment = new RoomEnvironment()
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer)

    const env_map = pmremGenerator.fromScene(environment).texture
    this.scene.background = env_map
    this.scene.environment = env_map
    this.scene.environmentIntensity = 1
  }

  set_color_environment(color: number = 0xffffff): void {
    this.scene.background = new THREE.Color(color)
  }

  async set_hdr_environment(url: string, ultra: boolean = false): Promise<void> {
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer)
    pmremGenerator.compileEquirectangularShader()
    const loader: RGBELoader | UltraHDRLoader = ultra ? new UltraHDRLoader() : new RGBELoader()

    await new Promise<void>((resolve, reject) => {
      loader.load(
        url,
        (texture) => {
          try {
            this.texture = texture
            const env_map = pmremGenerator.fromEquirectangular(texture).texture
            this.scene.background = env_map
            this.scene.environment = env_map
            this.scene.environmentIntensity = 1
            texture.dispose()
            pmremGenerator.dispose()

            // Emit textureloaded event
            this.dispatchEvent(new CustomEvent('textureloaded', { detail: { texture } }))

            // Also emit on settings for backwards compatibility
            this.settings.dispatchEvent(new CustomEvent('environmentTextureLoaded', { detail: { texture } }))

            resolve()
          } catch (e) {
            reject(e)
          }
        },
        undefined,
        (error) => {
          log.error('Error loading HDR texture:', error)
          reject(
            new GlimmerError(`Failed to load HDR texture from ${url}`, 'Environment', ERROR_CODES.HDR_LOAD_FAILED, {
              url,
              ultra,
              error,
            })
          )
        }
      )
    })
  }

  set_ambient_lighting(color: number = 0xddeeff, intensity: number = 2) {
    this.ambient = new THREE.AmbientLight(color, intensity)
    this.scene.add(this.ambient)
  }

  public dispose(): void {
    this.clear_environment()
    if (this.ambient) {
      this.scene.remove(this.ambient)
      this.ambient.dispose?.()
      this.ambient = null
    }
    if (this.env_map) {
      this.env_map.dispose()
      this.env_map = null
    }
    if (this.sky_env_rt) {
      safe_dispose(this.sky_env_rt)
      this.sky_env_rt = null
    }
    if (this.sky_pmrem) {
      safe_dispose(this.sky_pmrem)
      this.sky_pmrem = null
    }
    this.last_sky_dir = null
    if (this.texture) {
      this.texture.dispose()
      this.texture = null
    }
    if (this.sky) {
      this.scene.remove(this.sky)
      this.sky = null
    }
  }
}
