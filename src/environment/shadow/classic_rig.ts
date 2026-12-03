import * as THREE from 'three'
import { log } from '../../utils/log'
import {
  SHADOW_BIAS,
  SHADOW_BLUR_SAMPLES,
  SHADOW_CAMERA_PADDING,
  SHADOW_NORMAL_BIAS,
  SHADOW_RADIUS,
} from '../../utils/constants'
import { fit_shadow_map_size, measure_shadow_models } from './utils'
import type { ResolvedSunLight, ShadowRig, ShadowRigContext } from './types'

/**
 * Classic single-light shadow rig: one DirectionalLight with an auto-fitted
 * ortho shadow camera. Simple, predictable, seam-free — the right default up
 * to a few hundred meters. Larger scenes want the CSM rig instead.
 */
export class ClassicShadowRig implements ShadowRig {
  readonly kind = 'classic' as const
  private ctx: ShadowRigContext
  private dir_light: THREE.DirectionalLight | null = null

  constructor(ctx: ShadowRigContext) {
    this.ctx = ctx
  }

  get light(): THREE.DirectionalLight | null {
    return this.dir_light
  }

  update(sun: ResolvedSunLight): void {
    const { ctx } = this
    const sun_settings = ctx.settings.get('environment').sun
    this.dispose_light()

    const light = new THREE.DirectionalLight(sun.color, sun.intensity)
    const configured = new THREE.Vector3(...sun.position)
    if (sun_settings?.shadow) {
      ctx.renderer.shadowMap.enabled = true
      ctx.renderer.shadowMap.type = THREE.PCFSoftShadowMap
      light.castShadow = true
      const measured = measure_shadow_models(ctx.model_manager, true)
      if (!measured) log.warn('No models with shadows found to fit shadow map.')
      const max_dim = measured?.max_dim ?? 10
      const center = measured?.center ?? new THREE.Vector3()
      this.fit_shadow(light, max_dim)
      // Anchor the rig to the scene: target on the scene center and the
      // light pulled back past the scene extent, so no geometry sits behind
      // the shadow camera (which would silently lose its shadows when the
      // sun swings around an off-center scene).
      const direction = configured.clone().normalize()
      const distance = Math.max(configured.length(), max_dim)
      light.target.position.copy(center)
      ctx.scene.add(light.target)
      light.position.copy(center).addScaledVector(direction, distance)
      light.shadow.camera.far = distance + max_dim
      light.shadow.camera.updateProjectionMatrix()
    } else {
      light.position.copy(configured)
    }
    ctx.scene.add(light)
    this.dir_light = light
  }

  on_scene_changed(): void {
    // Nothing cached per model; Sun refreshes frozen maps separately.
  }

  dispose(): void {
    this.dispose_light()
  }

  private dispose_light(): void {
    if (this.dir_light) {
      this.ctx.scene.remove(this.dir_light)
      if (this.dir_light.target) this.ctx.scene.remove(this.dir_light.target)
      this.dir_light.dispose()
      this.dir_light = null
    }
  }

  private fit_shadow(light: THREE.DirectionalLight, max_dim: number): void {
    const mapSize = fit_shadow_map_size(max_dim, this.ctx.renderer.capabilities.maxTextureSize)
    log.debug('Shadow map size:', mapSize)
    light.shadow.mapSize.width = mapSize
    light.shadow.mapSize.height = mapSize
    const padding = SHADOW_CAMERA_PADDING
    light.shadow.camera.left = -(max_dim / 2 + padding)
    light.shadow.camera.right = max_dim / 2 + padding
    light.shadow.camera.top = max_dim / 2 + padding
    light.shadow.camera.bottom = -(max_dim / 2 + padding)
    light.shadow.camera.near = 0.1
    light.shadow.camera.far = max_dim * 2
    light.shadow.bias = SHADOW_BIAS
    light.shadow.normalBias = SHADOW_NORMAL_BIAS
    light.shadow.radius = SHADOW_RADIUS
    light.shadow.blurSamples = SHADOW_BLUR_SAMPLES
    log.info(`Recreated sun with shadow map size: ${mapSize}x${mapSize}`)
  }
}
