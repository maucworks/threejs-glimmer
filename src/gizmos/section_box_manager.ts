import { SectionBoxGizmo } from './section_box_gizmo'
import { SectionBox } from '../section/section_box'
import type { SectionBoxBounds } from '../section/section_box'
import type { Viewer } from '../viewer'
import type { Model } from '../model'
import { log } from '../utils/log'

/**
 * SectionBoxManager - High-level manager for section box feature
 *
 * Combines:
 * - SectionBoxGizmo (interactive editing)
 * - SectionBox (live clipping planes + earcut caps, no CSG)
 *
 * Events:
 * - 'editstart': Fired when entering edit mode
 *   detail: { bounds: SectionBoxBounds }
 * - 'boundschanged': Fired when bounds are modified during editing
 *   detail: { bounds: SectionBoxBounds }
 * - 'editend': Fired when exiting edit mode
 *   detail: { bounds: SectionBoxBounds }
 * - 'applied': Fired when the section is applied to a model
 *   detail: { bounds: SectionBoxBounds }
 *
 * Usage:
 * ```typescript
 * const manager = new SectionBoxManager(viewer)
 *
 * // Start interactive editing
 * manager.create_for_model(model)
 *
 * // Apply clipping section
 * manager.apply_to_model(model)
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
  private section_box: SectionBox
  private sectioned_model?: Model

  constructor(viewer: Viewer) {
    super()
    this.viewer = viewer
    this.section_box = new SectionBox()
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
    this.gizmo.enter_edit_mode(
      this.viewer.scene,
      this.viewer.camera,
      this.viewer.renderer.domElement,
      this.viewer.controls
    )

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
   * Apply live clipping-plane section to a model.
   * The original model stays in the scene; its materials are clipped and
   * solid caps are added. No geometry is duplicated (CSG backend removed).
   * @param model - Model to section
   * @param bounds - Optional bounds (uses gizmo bounds if not provided)
   */
  public apply_to_model(model: Model, bounds?: SectionBoxBounds): void {
    const actual_bounds = bounds ?? this.gizmo?.get_bounds()

    if (!actual_bounds) {
      throw new Error('No section box bounds available')
    }

    this.clear_result()

    this.section_box.set_bounds(actual_bounds)
    this.section_box.enable(this.viewer.scene, this.viewer.renderer, model.group)
    this.sectioned_model = model

    // Live-update while the gizmo is dragged
    this.gizmo?.addEventListener('boundschanged', (e) => {
      const b = (e as CustomEvent).detail.bounds as SectionBoxBounds
      this.section_box.set_bounds(b)
    })

    this.dispatchEvent(
      new CustomEvent('applied', {
        detail: { bounds: actual_bounds },
      })
    )

    log.info('Section box applied to model')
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
   * Clear section: remove caps, restore material clipping
   */
  public clear_result(): void {
    this.section_box.disable()
    this.sectioned_model = undefined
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
    this.section_box.dispose()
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
