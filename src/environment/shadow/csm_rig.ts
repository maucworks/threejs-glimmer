import * as THREE from 'three'
import { CSM } from 'three/examples/jsm/csm/CSM.js'
import { log } from '../../utils/log'
import { SHADOW_BLUR_SAMPLES, SHADOW_RADIUS } from '../../utils/constants'
import { measure_shadow_models } from './utils'
import { is_lit_material } from './types'
import type { ResolvedSunLight, ShadowRig, ShadowRigContext } from './types'

/**
 * Cascaded shadow map rig: one directional light per cascade with tight,
 * camera-following frustums. The right tool for large outdoor scenes where a
 * single map spreads its texels too thin; overkill below a few hundred
 * meters (use the classic rig there — no seams, no per-frame cost).
 */
export class CsmShadowRig implements ShadowRig {
  readonly kind = 'csm' as const
  private ctx: ShadowRigContext
  private csm: CSM | null = null
  private csm_key: string | null = null
  private csm_callback: ((delta: number) => void) | null = null

  constructor(ctx: ShadowRigContext) {
    this.ctx = ctx
  }

  get light(): THREE.DirectionalLight | null {
    return null
  }

  update(sun: ResolvedSunLight): void {
    const csm_settings = this.ctx.settings.get('environment').sun?.csm
    if (!csm_settings) return
    const range = this.resolve_range()
    const key = JSON.stringify({ ...csm_settings, max_far: range })
    // CSM lightDirection is the direction light travels (sun -> scene),
    // i.e. the opposite of the scene -> sun position vector.
    const travel = new THREE.Vector3(-sun.position[0], -sun.position[1], -sun.position[2]).normalize()

    if (!this.csm || this.csm_key !== key) {
      this.teardown_csm()
      // CSM renders real shadow maps: the renderer must have them enabled.
      this.ctx.renderer.shadowMap.enabled = true
      this.ctx.renderer.shadowMap.type = THREE.PCFSoftShadowMap
      this.csm = new CSM({
        camera: this.ctx.camera,
        parent: this.ctx.scene,
        cascades: csm_settings.cascades,
        maxFar: range,
        mode: csm_settings.split_mode,
        shadowMapSize: csm_settings.shadow_map_size,
        shadowBias: csm_settings.shadow_bias,
        lightDirection: travel.clone(),
        lightIntensity: sun.intensity,
        lightNear: 1,
        lightFar: range,
      })
      // Blend cascade boundaries so no hard transition lines stay visible.
      this.csm.fade = true
      this.sync_lights(sun)
      this.csm_callback = () => {
        this.csm?.update()
      }
      this.ctx.register_animation_callback(this.csm_callback)
      this.csm_key = key
    } else {
      this.csm.lightDirection.copy(travel)
      this.csm.lightIntensity = sun.intensity
      this.sync_lights(sun)
    }
    this.setup_materials()
  }

  on_scene_changed(): void {
    this.setup_materials()
  }

  dispose(): void {
    this.teardown_csm()
  }

  /**
   * Resolve the cascade range in meters. An explicit max_far wins; 0 (the
   * default) auto-fits the loaded models with margin, so the cascade
   * resolution always matches the architectural scale of the scene.
   */
  private resolve_range(): number {
    const configured = this.ctx.settings.get('environment').sun?.csm?.max_far ?? 0
    if (configured > 0) return configured
    const measured = measure_shadow_models(this.ctx.model_manager, false)
    if (!measured) return 1000
    const fitted = Math.min(6000, Math.max(100, measured.max_dim * 3))
    log.debug(`CSM range auto-fitted to scene: ${fitted.toFixed(0)} m (model extent ${measured.max_dim.toFixed(0)} m)`)
    return fitted
  }

  private sync_lights(sun: ResolvedSunLight): void {
    if (!this.csm) return
    const vsm = this.ctx.settings.get('environment').sun?.shadow_type === 'vsm'
    for (const light of this.csm.lights) {
      light.color.set(sun.color)
      light.intensity = sun.intensity
      light.shadow.normalBias = this.ctx.settings.get('environment').sun?.csm?.shadow_normal_bias ?? 0.1
      if (vsm) {
        light.shadow.radius = SHADOW_RADIUS
        light.shadow.blurSamples = SHADOW_BLUR_SAMPLES
      }
    }
  }

  /**
   * CSM only affects materials explicitly registered via setupMaterial.
   * Walk the scene and register every lit built-in material (re-run when
   * models load later). Custom ShaderMaterials are left alone.
   */
  private setup_materials(): void {
    if (!this.csm || !this.csm_key) return
    this.ctx.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh
      if (!mesh.isMesh) return
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const mat of mats) {
        if (!mat) continue
        const m = mat as THREE.Material
        if (!is_lit_material(m)) continue
        if ((m.userData as { csm_setup_key?: string }).csm_setup_key === this.csm_key) continue
        this.csm!.setupMaterial(m)
        ;(m.userData as { csm_setup_key?: string }).csm_setup_key = this.csm_key!
        m.needsUpdate = true
      }
    })
  }

  private teardown_csm(): void {
    if (this.csm_callback) {
      this.ctx.unregister_animation_callback(this.csm_callback)
      this.csm_callback = null
    }
    if (this.csm) {
      this.csm.remove()
      this.csm.dispose()
      this.csm = null
    }
    this.csm_key = null
  }
}
