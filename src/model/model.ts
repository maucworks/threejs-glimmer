import { v4 as uuidv4 } from 'uuid'
import * as THREE from 'three'
import { ModelLoader } from './model_loader'
import { Viewer } from '../viewer'
// import { EdgeDecorator } from "./edge_decorator";
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader'
import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial'
import { ConditionalEdgesGeometry } from '../components/conditional_lines/conditional_edges_geometry'
import { ConditionalLineSegmentsGeometry } from '../components/conditional_lines/conditional_line_segments_geometry'
import { ConditionalEdgesShader } from '../shaders/conditional_edges_shader'
import { ConditionalLineMaterial } from '../shaders/conditional_line_material'
import type { ModelSettingsType } from '../settings/schema'

export interface EdgeOverlayUserData {
  is_threshold_edge?: unknown
  is_conditional_edge?: unknown
}

/**
 * True when the object is an edge decoration itself or lives inside one.
 * Edge overlays (LineSegments2 fat lines and their groups) must never cast
 * or receive shadows: they are zero-thickness decoration, and a shadow map
 * has no sensible depth for them — LineSegments2 even renders garbage into
 * depth passes, producing striped shadow artefacts.
 */
export function is_edge_overlay(obj: THREE.Object3D): boolean {
  let node: THREE.Object3D | null = obj
  while (node) {
    const data = node.userData as EdgeOverlayUserData | undefined
    if (data?.is_threshold_edge || data?.is_conditional_edge) return true
    node = node.parent
  }
  return false
}

/**
 * Enable shadow casting/receiving on real meshes, skipping edge overlays.
 */
export function apply_shadow_flags(root: THREE.Object3D): void {
  root.traverse((c) => {
    const mesh = c as THREE.Mesh
    if (!mesh.isMesh || is_edge_overlay(c)) return
    mesh.castShadow = true
    mesh.receiveShadow = true
  })
}

export class Model {
  public group: THREE.Group
  // public mixers: THREE.AnimationMixer[] = []
  private loader: ModelLoader
  private viewer: Viewer
  private scene: THREE.Scene
  public settings: ModelSettingsType

  constructor(viewer: Viewer, loader: ModelLoader, modelsettings: ModelSettingsType, name?: string) {
    this.group = new THREE.Group()
    if (name) {
      this.group.name = name
    } else {
      this.group.name = uuidv4()
    }
    this.viewer = viewer
    this.scene = viewer.scene
    this.loader = loader
    this.settings = modelsettings
  }

  /**
   * Load the model from the settings URL and add it to the scene.
   * This method will also handle animations, edges, and other settings.
   */
  async load(): Promise<this> {
    try {
      const url = this.settings.url

      if (!url || typeof url !== 'string' || url.trim() === '') {
        throw new Error('Invalid model URL: URL must be a non-empty string')
      }

      const gltf: GLTF = await this.loader.load_gltf(url)

      if (!gltf || !gltf.scene) {
        throw new Error('Invalid GLTF data: no scene found')
      }

      const animations = gltf.animations as THREE.AnimationClip[]
      // Add the GLTF scene to your group
      this.group = gltf.scene as THREE.Group
      this.group.name = url
      this.scene.add(this.group)
      // AnimationMixer must target the gltf.scene!
      if (animations && animations.length) {
        const mixer = new THREE.AnimationMixer(gltf.scene)
        // this.mixers.push(mixer)
        for (const clip of animations) {
          mixer.clipAction(clip).play()
        }
        // Register the mixer with the viewer
        this.viewer.register_animation_mixer(mixer)
      }

      // Apply any additional settings (e.g., edges, color, visibility, transforms)
      if (this.settings.color) this.set_color(this.settings.color)

      // Apply visibility (default: true)
      if (this.settings.visible !== undefined) {
        this.set_visible(this.settings.visible)
      }

      // Apply transforms
      if (this.settings.position || this.settings.rotation || this.settings.scale !== undefined) {
        this.set_transform({
          position: this.settings.position,
          rotation: this.settings.rotation,
          scale: this.settings.scale,
        })
      }

      if (this.settings.conditional_edges) {
        this.add_conditional_edges(
          this.settings.conditional_edges.color ?? 0x000000,
          this.settings.conditional_edges.line_width ?? 1,
          this.settings.conditional_edges.threshold_angle ?? 1
        )
      }
      if (this.settings.threshold_edges) {
        this.add_threshold_edges(
          this.settings.threshold_edges.threshold_angle ?? 60,
          this.settings.threshold_edges.color ?? 0x000000,
          this.settings.threshold_edges.line_width ?? 1
        )
      }
      if (this.settings.frame_object) {
        this.viewer.frame_object(
          this.group,
          this.settings.frame_object.fit_offset ?? 1,
          this.settings.frame_object.height_offset ?? 0
        )
      }

      // Set shadows on real meshes in the loaded scene.
      // Edge overlays (LineSegments2 fat lines) are skipped: they have no
      // surface for a shadow map to resolve, and casting from them produces
      // striped artefacts (notably on thin animated geometry).
      apply_shadow_flags(gltf.scene)

      return this
    } catch (error) {
      this.scene.remove(this.group)
      throw new Error(`Failed to load model: ${error instanceof Error ? error.message : error}`)
    }
  }

  add_threshold_edges(angle_degrees: number = 60, color: number = 0x000000, line_width: number = 1): void {
    this._remove_group_by_user_data('is_threshold_edge')

    const result: any[] = []
    this.group.traverse((c) => {
      if (c.userData.is_threshold_edge) return
      if (c.userData.is_conditional_edge) return

      if ((c as THREE.Mesh).isMesh) {
        if (!c.name || c.name.trim() === '') {
          return
        }
        const baked_mesh = this._bake_mesh(c as THREE.Mesh)
        const threshold_edges = this._generate_threshold_edges(
          baked_mesh,
          angle_degrees,
          color,
          line_width
        ) as LineSegments2
        if (threshold_edges) {
          result.push({
            mesh: c,
            threshold_edges: threshold_edges,
          })
        }
      }
    })
    result.forEach((r) => {
      r.mesh.renderOrder = 0
      r.threshold_edges.renderOrder = 1
      // Edge decoration must never interact with shadow maps (see apply_shadow_flags).
      r.threshold_edges.castShadow = false
      r.threshold_edges.receiveShadow = false
      r.mesh.add(r.threshold_edges)
    })
  }

  add_conditional_edges(color: number = 0x000000, line_width: number = 1, threshold_angle: number = 1): void {
    this._remove_group_by_user_data('is_conditional_edge')

    const result: any[] = []
    this.group.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        const baked_mesh = this._bake_mesh(c as THREE.Mesh)
        const mesh = c as THREE.Mesh
        const conditional_edges = this._generate_conditional_thick_edges(
          baked_mesh,
          color,
          line_width,
          threshold_angle
        ) as LineSegments2
        result.push({
          mesh: mesh,
          conditional_edges: conditional_edges,
        })
        // this.conditional_edges_group!.add(conditional_edges);
      }
    })
    result.forEach((r) => {
      r.mesh.renderOrder = 0
      r.conditional_edges.renderOrder = 1
      r.mesh.add(r.conditional_edges)
    })
  }

  set_color(color: THREE.ColorRepresentation): void {
    this.group.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        const mesh = c as THREE.Mesh
        if ((mesh.material as any).color) {
          ;(mesh.material as any).color.set(color)
        }
      }
    })
  }

  /**
   * Set the visibility of the model.
   * @param visible - Whether the model should be visible.
   */
  set_visible(visible: boolean): void {
    this.group.visible = visible
  }

  /**
   * Set the transform (position, rotation, scale) of the model.
   * @param transform - Object containing optional position, rotation, and scale.
   */
  set_transform(transform: {
    position?: [number, number, number]
    rotation?: [number, number, number]
    scale?: number | [number, number, number]
  }): void {
    if (transform.position) {
      this.group.position.set(transform.position[0], transform.position[1], transform.position[2])
    }
    if (transform.rotation) {
      this.group.rotation.set(transform.rotation[0], transform.rotation[1], transform.rotation[2])
    }
    if (transform.scale !== undefined) {
      if (typeof transform.scale === 'number') {
        this.group.scale.set(transform.scale, transform.scale, transform.scale)
      } else {
        this.group.scale.set(transform.scale[0], transform.scale[1], transform.scale[2])
      }
    }
  }

  /**
   * Get the current transform (position, rotation, scale) of the model.
   * @returns Object containing position, rotation, and scale arrays.
   */
  get_transform(): {
    position: [number, number, number]
    rotation: [number, number, number]
    scale: [number, number, number]
  } {
    return {
      position: [this.group.position.x, this.group.position.y, this.group.position.z],
      rotation: [this.group.rotation.x, this.group.rotation.y, this.group.rotation.z],
      scale: [this.group.scale.x, this.group.scale.y, this.group.scale.z],
    }
  }

  set_threshold_edge_line_width(width: number): void {
    this.group.traverse((c) => {
      if (c.userData.is_threshold_edge) {
        c.traverse((obj) => {
          if ('material' in obj) {
            const mat: any = (obj as any).material
            if (mat && mat.linewidth !== undefined) {
              mat.linewidth = width
            }
          }
        })
      }
    })
  }

  set_conditional_edge_line_width(width: number): void {
    this.group.traverse((c) => {
      if (c.userData.is_conditional_edge) {
        c.traverse((obj) => {
          if ('material' in obj) {
            const mat: any = (obj as any).material
            if (mat && mat.linewidth !== undefined) {
              mat.linewidth = width
            }
          }
        })
      }
    })
  }

  /**
   * Remove model and its edge decorations from the scene,
   * and dispose all geometries, materials, and textures.
   */
  remove(): void {
    // Remove from scene
    this.scene.remove(this.group)

    // Proactively unregister resolution materials for edge decorations
    this.group.traverse((obj) => {
      const mat: any = (obj as any).material
      if (mat) {
        ;(this.viewer as any).unregister_resolution_material?.(mat)
      }
    })

    // Dispose all meshes in the main group
    this._dispose_group(this.group)

    this._remove_group_by_user_data('is_conditional_edge')
    this._remove_group_by_user_data('is_threshold_edge')
  }

  /**
   * Helper to dispose all geometry, material, and textures in a group recursively.
   */
  private _dispose_group(group: THREE.Group) {
    group.traverse((obj) => {
      // Dispose geometry
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh
        if (mesh.geometry) {
          mesh.geometry.dispose()
        }
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((mat) => this._dispose_material(mat))
        } else if (mesh.material) {
          this._dispose_material(mesh.material)
        }
      }
      // Dispose lines (LineSegments2 etc.)
      if ((obj as THREE.LineSegments).isLineSegments) {
        const line = obj as THREE.LineSegments
        if (line.geometry) {
          line.geometry.dispose()
        }
        if (Array.isArray(line.material)) {
          line.material.forEach((mat) => this._dispose_material(mat))
        } else if (line.material) {
          this._dispose_material(line.material)
        }
      }
    })
  }

  // helper to remove all children with a specific userData key
  private _remove_group_by_user_data(key: string): void {
    const to_remove: THREE.Object3D[] = []
    this.group.traverse((c) => {
      if (c.userData[key] && c.parent) {
        to_remove.push(c)
      }
    })
    to_remove.forEach((c) => {
      c.parent!.remove(c)
      this._dispose_group(c as THREE.Group)
    })
  }

  /*
   * Helper to bake a mesh into a new geometry.
   */
  private _bake_mesh(mesh: THREE.Mesh) {
    const g = mesh.geometry.clone().toNonIndexed()
    ;['normal', 'uv', 'uv2'].forEach((attr) => g.deleteAttribute(attr))
    const merged = BufferGeometryUtils.mergeVertices(g)
    const m = new THREE.Mesh(merged)
    return m
  }

  /**
   * Helper to dispose a material and its textures.
   */
  private _dispose_material(material: THREE.Material) {
    // Dispose textures if present
    for (const key in material) {
      const value = (material as any)[key]
      if (value && value.isTexture) {
        value.dispose()
      }
    }
    material.dispose()
  }

  /**
   * Create threshold‑based edges for a mesh.
   *
   * @param mesh - The mesh whose edges to extract.
   * @param thresholdAngle - Angle in degrees; edges between faces with normals >= this angle are shown.
   * @param color - Edge line color.
   * @param linewidth - Edge line width.
   * @returns LineSegments2 object representing the thick edges.
   *
   * Note: This uses Three.js's EdgesGeometry and fat line support (LineSegments2/LineMaterial).
   */
  private _generate_threshold_edges(
    mesh: THREE.Mesh,
    thresholdAngle: number,
    color: THREE.Color | string | number,
    linewidth = 1
  ): LineSegments2 | undefined {
    // Extract raw edges from geometry
    if (
      mesh.geometry &&
      (mesh.geometry as THREE.BufferGeometry).attributes &&
      (mesh.geometry as THREE.BufferGeometry).attributes.position &&
      (mesh.geometry as THREE.BufferGeometry).attributes.position.count > 0
    ) {
      const edges = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle)
      const lsGeom = new LineSegmentsGeometry().fromEdgesGeometry(edges)
      const mat = new LineMaterial({
        color: color,
        linewidth,
      })
      ;(this.viewer as any).register_resolution_material?.(mat)
      const lines = new LineSegments2(lsGeom, mat)
      // lines.position.copy(mesh.position);
      // lines.rotation.copy(mesh.rotation);
      // lines.scale.copy(mesh.scale);
      lines.userData.is_threshold_edge = true
      return lines
    }
    return undefined
  }

  /**
   * Create conditional-shader edges for a mesh.
   *
   * This produces a group containing both thin (shader) and thick (fat line) edge renderings,
   * using custom conditional edge logic.
   *
   * @param mesh - The mesh whose conditional edges to compute.
   * @param color - Edge color.
   * @param linewidth - Edge line width for the thick line (default: 1).
   * @returns THREE.Group containing both thin (LineSegments) and thick (LineSegments2) edge objects.
   *
   * Note: Due to Three.js's typing limitations, type assertions are used when passing custom geometry/materials.
   */
  private _generate_conditional_thick_edges(
    mesh: THREE.Mesh,
    color: THREE.Color | string | number,
    linewidth = 1,
    thresholdAngle = 2
  ): THREE.Object3D {
    const group = new THREE.Group()

    const condGeo = new ConditionalEdgesGeometry(mesh.geometry, thresholdAngle)

    // Thick line: uses custom geometry and material for fat line support
    // Type assertions are necessary due to custom class signatures
    const thickGeom = new ConditionalLineSegmentsGeometry().from_conditional_edges_geometry(
      condGeo as any // <-- Accepts custom attributes, OK for Three.js usage
    ) as LineSegmentsGeometry
    const thickMat = new ConditionalLineMaterial({
      color,
      linewidth,
    })
    // LineSegments2 expects a LineMaterial, so we cast our custom material accordingly.
    ;(this.viewer as any).register_resolution_material?.(thickMat)
    const thick = new LineSegments2(thickGeom, thickMat as unknown as LineMaterial)
    // Edge decoration must never interact with shadow maps (see apply_shadow_flags).
    thick.castShadow = false
    thick.receiveShadow = false

    group.add(thick)
    group.userData.is_conditional_edge = true
    return group
  }
  // fallback
  private _generate_conditional_thin_edges(
    mesh: THREE.Mesh,
    color: THREE.Color | string | number,
    thresholdAngle = 2
  ): THREE.Object3D {
    const group = new THREE.Group()
    const condGeo = new ConditionalEdgesGeometry(mesh.geometry, thresholdAngle)
    const condMat = new THREE.ShaderMaterial(ConditionalEdgesShader)
    condMat.uniforms.diffuse.value.set(color as any)
    const thin = new THREE.LineSegments(condGeo, condMat)
    group.add(thin)
    return group
  }

  public dispose(): void {
    this.remove()
  }
}
