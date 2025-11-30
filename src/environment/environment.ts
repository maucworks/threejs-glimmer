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
  }

  set_room_environment(): void {
    const environment = new RoomEnvironment()
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer)

    const env_map = pmremGenerator.fromScene(environment).texture
    this.scene.background = env_map
    this.scene.environment = env_map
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
