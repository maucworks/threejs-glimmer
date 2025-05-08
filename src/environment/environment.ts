import * as THREE from 'three'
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
  private texture: THREE.Texture | null = null
  public sun: THREE.DirectionalLight | null = null
  public ambient: THREE.AmbientLight | null = null
  public room: RoomEnvironment | null = null
  public env_map: THREE.Texture | null = null
  public sky: Sky | null = null

  constructor(viewer: Viewer) {
    this.settings = viewer.settings
    this.renderer = viewer.renderer
    this.scene = viewer.scene
    // Listen for settings updates
    this.settings.addEventListener('update', (event: Event) => {
      const newSettings = (event as CustomEvent).detail
      this.update(newSettings.environment)
    })
    // Initial setup
    this.update(this.settings.get('environment'))
  }

  update(environmentSettings: any): void {
    console.log('Updating environment settings:', environmentSettings)
    const type = environmentSettings.type
    const url = environmentSettings.url

    if (type === 'hdr' || type === 'ultra') {
      this.clear_environment()
      this.set_hdr_environment(url, type === 'ultra')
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

  set_hdr_environment(url: string, ultra: boolean = false): void {
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer)
    pmremGenerator.compileEquirectangularShader()
    let loader: RGBELoader | UltraHDRLoader
    if (ultra) {
      console.log('Using UltraHDRLoader')
      loader = new UltraHDRLoader()
    } else {
      console.log('Using RGBELoader')
      loader = new RGBELoader()
    }

    loader.load(
      `${url}`,
      (texture) => {
        console.log('Loaded HDR texture:', texture)
        this.texture = texture
        const env_map = pmremGenerator.fromEquirectangular(texture).texture

        this.scene.background = env_map
        this.scene.environment = env_map
        const pos = this._infer_sun_position_from_env_map()
        console.log('Inferred sun position:', pos)
        this.sun?.position.copy(pos)
        texture.dispose()
        pmremGenerator.dispose()
      },
      undefined,
      (error) => {
        console.error('Error loading HDR texture:', error)
      }
    )
  }

  set_ambient_lighting(color: number = 0xddeeff, intensity: number = 2) {
    this.ambient = new THREE.AmbientLight(color, intensity)
    this.scene.add(this.ambient)
  }

  private _infer_sun_position_from_env_map(): THREE.Vector3 {
    // const texture = this.env_map as THREE.Texture;
    // console.log("texture:", texture);
    // if (!texture || !texture.image || !texture.image.data) {
    // console.warn("Scene background is not a valid environment map texture.");
    // return new THREE.Vector3(0, 1, 0).normalize(); // Default fallback direction
    // }
    if (!this.texture || !this.texture.image) {
      console.warn('Scene background is not a valid environment map texture.')
      return new THREE.Vector3(0, 1, 0).normalize() // Default fallback direction
    }
    const texture = this.texture as THREE.Texture
    const width = texture.image.width
    const height = texture.image.height
    const data = texture.image.data // Float32Array with RGBE format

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
}
