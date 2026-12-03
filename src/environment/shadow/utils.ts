import * as THREE from 'three'
import type { ModelManager } from '../../model'
import type { ShadowType } from '../../settings/schema'
import { SHADOW_BASE_RESOLUTION, SHADOW_BLUR_SAMPLES, SHADOW_RADIUS, SHADOW_SCALE_DIVISOR } from '../../utils/constants'

export interface ShadowSceneBounds {
  center: THREE.Vector3
  max_dim: number
}

/**
 * Measure the shadow-relevant scene in meters. With shadow_only, skips
 * models opted out of shadows (classic rig); otherwise measures everything
 * (CSM range fitting). Returns null when there is nothing to measure —
 * callers keep their own legacy fallbacks.
 */
export function measure_shadow_models(
  model_manager: ModelManager | undefined,
  shadow_only: boolean
): ShadowSceneBounds | null {
  const box = new THREE.Box3()
  let found = false
  if (model_manager) {
    for (const m of model_manager.models.values()) {
      if (shadow_only && !m.settings.shadow) continue
      if (!m.group) continue
      box.expandByObject(m.group)
      found = true
    }
  }
  if (!found || box.isEmpty()) return null
  const size = box.getSize(new THREE.Vector3())
  return {
    center: box.getCenter(new THREE.Vector3()),
    max_dim: Math.max(size.x, size.y, size.z, 1),
  }
}

/**
 * Shadow map resolution for a scene extent: one doubling per
 * SHADOW_SCALE_DIVISOR world units, capped by the device.
 */
export function fit_shadow_map_size(max_dim: number, max_texture_size: number): number {
  const scale_factor = Math.ceil(Math.max(max_dim, 1) / SHADOW_SCALE_DIVISOR)
  return Math.min(Math.pow(2, Math.ceil(Math.log2(SHADOW_BASE_RESOLUTION * scale_factor))), max_texture_size)
}

/** Map a configured shadow algorithm onto its three.js constant. */
export function map_shadow_type(type: ShadowType | undefined): number | null {
  switch (type) {
    case 'basic':
      return THREE.BasicShadowMap
    case 'pcf':
      return THREE.PCFShadowMap
    case 'pcfsoft':
      return THREE.PCFSoftShadowMap
    case 'vsm':
      return THREE.VSMShadowMap
    default:
      return null
  }
}

/**
 * VSM needs an explicit blur kernel; other algorithms ignore these settings.
 */
export function apply_vsm_blur(light: THREE.DirectionalLight): void {
  light.shadow.radius = SHADOW_RADIUS
  light.shadow.blurSamples = SHADOW_BLUR_SAMPLES
}

/**
 * Freeze handling: with frozen maps the shadow pass renders once on demand.
 * Shadow maps are light-space, so orbiting never invalidates them.
 */
export function refresh_frozen_maps(renderer: THREE.WebGLRenderer, frozen: boolean): void {
  renderer.shadowMap.autoUpdate = !frozen
  if (frozen) renderer.shadowMap.needsUpdate = true
}
