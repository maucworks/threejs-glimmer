import * as THREE from 'three'
import { Viewer } from '../viewer'
import { Settings } from '../settings'
import { get_max_dim } from '../utils'
import { SunSettingsType } from '../settings/schema'

export class Sun {
  private viewer: any
  private scene: THREE.Scene
  private settings: Settings
  private sun_settings: SunSettingsType
  public sun: THREE.DirectionalLight | null = null

  constructor(viewer: Viewer) {
    this.viewer = viewer
    this.scene = viewer.scene
    this.settings = viewer.settings
    this.sun_settings = this.settings.get('environment').sun

    this.settings.addEventListener('update', (event: Event) => {
      const newSettings = (event as CustomEvent).detail
      this.update(newSettings.environment)
    })
  }

  update(environmentSettings: any): void {
    const sun_settings = environmentSettings.sun
    if (!sun_settings) {
      this.sun = null
      return
    }
    this.sun_create()
  }

  sun_fit_object(fit_object: THREE.Object3D = this.scene) {
    const max_dim = get_max_dim(fit_object)
    let pos = new THREE.Vector3(0, 1, 0).normalize()
    pos = pos.multiplyScalar(max_dim * 2)
    if (this.sun) {
      pos = this.sun.position.clone()
    }
  }

  sun_fit_shadow(fit_object: THREE.Object3D = this.scene) {
    const max_dim = get_max_dim(fit_object)
    // Calculate and set shadow map size
    const baseResolution = 512
    const scaleFactor = Math.ceil(max_dim / 100) // Adjust divisor for sensitivity
    const mapSize = Math.min(
      Math.pow(2, Math.ceil(Math.log2(baseResolution * scaleFactor))),
      this.viewer.renderer.capabilities.maxTextureSize // Ensure it's within the device limit
    )
    console.log('Shadow map size:', mapSize)
    if (this.sun) {
      this.sun.shadow.mapSize.width = mapSize
      this.sun.shadow.mapSize.height = mapSize
      // Configure shadow camera frustum
      const padding = 30 // Extra padding for coverage
      this.sun.shadow.camera.left = -(max_dim / 2 + padding)
      this.sun.shadow.camera.right = max_dim / 2 + padding
      this.sun.shadow.camera.top = max_dim / 2 + padding
      this.sun.shadow.camera.bottom = -(max_dim / 2 + padding)
      this.sun.shadow.camera.near = 0.1
      this.sun.shadow.camera.far = max_dim * 2 // Extend far enough to cover the scene
      // Configure shadow bias and other shadow settings
      this.sun.shadow.bias = -0.001 // Adjust to avoid shadow acne
      this.sun.shadow.radius = 3
      this.sun.shadow.blurSamples = 16 // For VSMShadowMap only
      console.log(`Recreated sun with shadow map size: ${mapSize}x${mapSize}`)
    }
  }
  sun_create(): void {
    // Remove the existing sun from the scene (if it exists)
    if (this.sun) {
      this.scene.remove(this.sun)
      this.sun.dispose()
      this.sun = null
    }
    // Create a new sun (DirectionalLight)
    const color = this.sun_settings.color
    const intensity = this.sun_settings.intensity
    this.sun = new THREE.DirectionalLight(color, intensity)
    if (this.sun_settings.shadow) {
      this.viewer.renderer.shadowMap.enabled = true
      this.sun.castShadow = true
      this.sun_fit_shadow()
    }
    // Add the new sun to the scene
    this.scene.add(this.sun)
  }
}
