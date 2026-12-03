import type {
  DirectionalLight,
  Material,
  MeshLambertMaterial,
  MeshPhongMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three'
import type { Settings } from '../../settings'
import type { ModelManager } from '../../model'

/**
 * Light parameters resolved by Sun (from solar math, HDR inference or plain
 * configuration). Rigs consume these without ever touching settings, so
 * repeated updates cannot drift.
 */
export interface ResolvedSunLight {
  position: [number, number, number]
  intensity: number
  color: number
}

/**
 * Everything a shadow backend needs, without importing Viewer (avoids
 * import cycles; Sun assembles this from its own references).
 */
export interface ShadowRigContext {
  scene: Scene
  camera: PerspectiveCamera
  renderer: WebGLRenderer
  settings: Settings
  model_manager: ModelManager
  register_animation_callback(callback: (delta: number) => void): void
  unregister_animation_callback(callback: (delta: number) => void): void
}

/**
 * A shadow backend. Classic owns one fitted DirectionalLight; CSM owns one
 * light per cascade. Future backends (WebGPU PCSS node, …) implement this
 * same surface so Sun never changes.
 */
export interface ShadowRig {
  readonly kind: 'classic' | 'csm'
  /** Currently active light, if the backend exposes a single one. */
  readonly light: DirectionalLight | null
  /** (Re)build or steer the backend toward the resolved sun. */
  update(sun: ResolvedSunLight): void
  /** React to scene changes (late models, edits) without full rebuild. */
  on_scene_changed(): void
  dispose(): void
}

/** True for materials that respond to lights (and to CSM shader patching). */
export function is_lit_material(material: Material): boolean {
  return (
    (material as MeshStandardMaterial).isMeshStandardMaterial ||
    (material as MeshLambertMaterial).isMeshLambertMaterial ||
    (material as MeshPhongMaterial).isMeshPhongMaterial
  )
}

/** Visit every material in the scene (skips null slots in multi-materials). */
export function for_each_material(scene: Scene, callback: (material: Material) => void): void {
  scene.traverse((obj) => {
    const mesh = obj as { isMesh?: boolean; material?: Material | Material[] | null }
    if (!mesh.isMesh) return
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const mat of mats) {
      if (mat) callback(mat as Material)
    }
  })
}

/** Mark lit built-in materials for recompile (e.g. after a shadow-type switch). */
export function refresh_materials(scene: Scene): void {
  for_each_material(scene, (m) => {
    if (is_lit_material(m)) m.needsUpdate = true
  })
}
