import * as THREE from 'three'
import { Sun } from './sun'
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader'
import { UltraHDRLoader } from 'three/examples/jsm/loaders/UltraHDRLoader'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

import { Settings } from '../settings'
import { Viewer } from '../viewer'

export class Environment {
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

  async update(environment_settings: any): Promise<void> {
    console.log('Updating environment settings:', environment_settings)
    const type = environment_settings.type
    const url = environment_settings.url

    if (type === 'hdr' || type === 'ultra') {
      this.clear_environment()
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
    let loader: RGBELoader | UltraHDRLoader
    if (ultra) {
      loader = new UltraHDRLoader()
    } else {
      loader = new RGBELoader()
    }

    loader.load(
      `${url}`,
      (texture) => {
        this.texture = texture
        const env_map = pmremGenerator.fromEquirectangular(texture).texture

        this.scene.background = env_map
        this.scene.environment = env_map
        texture.dispose()
        pmremGenerator.dispose()
        this.settings.dispatchEvent(new CustomEvent('environmentTextureLoaded', { detail: { texture } }))

        return Promise.resolve()
      },
      undefined,
      (error) => {
        console.error('Error loading HDR texture:', error)
        return Promise.reject(error)
      }
    )
  }

  set_ambient_lighting(color: number = 0xddeeff, intensity: number = 2) {
    this.ambient = new THREE.AmbientLight(color, intensity)
    this.scene.add(this.ambient)
  }
}
