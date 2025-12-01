import * as THREE from 'three'
import { SectionBoxGizmo } from './section_box_gizmo'
import { CSGSectionOperator } from '../section/csg_section_operator'
import type { SectionBoxBounds } from '../section/section_box'
import type { Viewer } from '../viewer'
import type { Model } from '../model'
import { log } from '../utils/log'

/**
 * SectionBoxManager - High-level manager for section box feature
 *
 * Combines:
 * - SectionBoxGizmo (interactive editing)
 * - CSGSectionOperator (geometry processing)
 * - Result lifecycle (scene management)
 *
 * Events:
 * - 'editstart': Fired when entering edit mode
 *   detail: { bounds: SectionBoxBounds }
 * - 'boundschanged': Fired when bounds are modified during editing
 *   detail: { bounds: SectionBoxBounds }
 * - 'editend': Fired when exiting edit mode
 *   detail: { bounds: SectionBoxBounds }
 * - 'applied': Fired when CSG operation is applied to model
 *   detail: { bounds: SectionBoxBounds }
 *
 * Usage:
 * ```typescript
 * const manager = new SectionBoxManager(viewer)
 *
 * // Start interactive editing
 * manager.create_for_model(model)
 *
 * // Apply CSG cut
 * const result = manager.apply_to_model(model)
 *
 * // Finalize and get bounds
 * const bounds = manager.finalize()
 *
 * // Clean up
 * manager.clear_result()
 * ```
 */
export class SectionBoxManager extends EventTarget {
  private viewer: Viewer
  private gizmo?: SectionBoxGizmo
  private csg_operator: CSGSectionOperator
  private section_result?: THREE.Group
  private original_model_visibility: Map<Model, boolean> = new Map()

  constructor(viewer: Viewer) {
    super()
    this.viewer = viewer
    this.csg_operator = new CSGSectionOperator()
  }

  /**
   * Create gizmo and enter interactive edit mode
   * @param model - Model to fit the section box to
   */
  public create_for_model(model: Model): void {
    if (this.gizmo) {
      this.dispose_gizmo()
    }

    this.gizmo = new SectionBoxGizmo()
    this.gizmo.fit_to_model(model.group)
    this.gizmo.enter_edit_mode(this.viewer.scene, this.viewer.camera, this.viewer.renderer.domElement, this.viewer.controls)

    // Forward boundschanged events from gizmo
    this.gizmo.addEventListener('boundschanged', (e) => {
      this.dispatchEvent(
        new CustomEvent('boundschanged', {
          detail: (e as CustomEvent).detail,
        })
      )
    })

    this.dispatchEvent(
      new CustomEvent('editstart', {
        detail: { bounds: this.gizmo.get_bounds() },
      })
    )

    log.info('Section box edit mode started')
  }

  /**
   * Apply CSG section operation to model
   * @param model - Model to section
   * @param bounds - Optional bounds (uses gizmo bounds if not provided)
   * @returns Group containing sectioned meshes
   */
  public apply_to_model(model: Model, bounds?: SectionBoxBounds): THREE.Group {
    // Get bounds from parameter or gizmo
    const actual_bounds = bounds ?? this.gizmo?.get_bounds()

    if (!actual_bounds) {
      throw new Error('No section box bounds available')
    }

    // Clear previous result
    this.clear_result()

    // Apply CSG operation (pure function)
    this.section_result = this.csg_operator.apply(model.group, actual_bounds)

    // Manage scene state
    this.original_model_visibility.set(model, model.group.visible)
    model.set_visible(false)
    this.viewer.scene.add(this.section_result)

    this.dispatchEvent(
      new CustomEvent('applied', {
        detail: { bounds: actual_bounds },
      })
    )

    log.info('Section box applied to model')

    return this.section_result
  }

  /**
   * Exit edit mode and finalize bounds
   * @returns Final bounds or null if no gizmo active
   */
  public finalize(): SectionBoxBounds | null {
    if (!this.gizmo) {
      log.warn('No active gizmo to finalize')
      return null
    }

    const bounds = this.gizmo.get_bounds()
    this.gizmo.exit_edit_mode(this.viewer.scene)

    this.dispatchEvent(
      new CustomEvent('editend', {
        detail: { bounds },
      })
    )

    log.info('Section box edit mode ended')

    return bounds
  }

  /**
   * Clear CSG result and restore original model visibility
   */
  public clear_result(): void {
    if (this.section_result) {
      this.viewer.scene.remove(this.section_result)

      // Dispose geometry and materials
      this.section_result.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose()

          if (Array.isArray(child.material)) {
            child.material.forEach((mat) => mat.dispose())
          } else {
            child.material.dispose()
          }
        }
      })

      this.section_result = undefined
    }

    // Restore original model visibility
    this.original_model_visibility.forEach((visible, model) => {
      model.set_visible(visible)
    })
    this.original_model_visibility.clear()
  }

  /**
   * Get current bounds (if gizmo exists)
   */
  public get_bounds(): SectionBoxBounds | null {
    return this.gizmo?.get_bounds() ?? null
  }

  /**
   * Check if currently in edit mode
   */
  public get is_editing(): boolean {
    return this.gizmo !== undefined && this.gizmo.is_editing
  }

  /**
   * Dispose all resources
   */
  public dispose(): void {
    this.dispose_gizmo()
    this.clear_result()
    this.csg_operator.dispose()
  }

  /**
   * Internal: dispose gizmo
   */
  private dispose_gizmo(): void {
    if (this.gizmo) {
      this.gizmo.exit_edit_mode(this.viewer.scene)
      this.gizmo.dispose()
      this.gizmo = undefined
    }
  }
}
