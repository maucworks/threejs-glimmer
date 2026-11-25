import * as THREE from 'three'
import { PlaneHandle } from '../section/plane_handle'
import type { SectionBoxBounds } from '../section/section_box'

/**
 * SectionBoxGizmo - Interactive 3D editor for section box bounds
 *
 * Provides visual handles and mouse interactions for editing section box.
 * Emits 'boundschanged' events during editing.
 *
 * Events:
 * - 'boundschanged': Fired when bounds are modified
 *   detail: { bounds: SectionBoxBounds }
 *
 * Usage:
 * ```typescript
 * const gizmo = new SectionBoxGizmo()
 * gizmo.fit_to_model(model)
 * gizmo.enter_edit_mode(scene, camera, domElement)
 *
 * gizmo.addEventListener('boundschanged', (e) => {
 *   console.log('New bounds:', e.detail.bounds)
 * })
 *
 * // Later:
 * const finalBounds = gizmo.finalize(scene)
 * ```
 */
export class SectionBoxGizmo extends EventTarget {
  private bounds: THREE.Box3
  private box_helper?: THREE.Box3Helper
  private plane_handles: PlaneHandle[] = []
  private edit_mode: boolean = false
  private active_handle?: PlaneHandle
  private drag_start_value: number = 0
  private drag_start_mouse: THREE.Vector2 = new THREE.Vector2()
  private orbit_controls?: any
  private event_listeners: Array<{
    element: HTMLElement
    type: string
    handler: EventListener
  }> = []

  constructor(initial_bounds?: SectionBoxBounds | THREE.Box3) {
    super()

    if (initial_bounds instanceof THREE.Box3) {
      this.bounds = initial_bounds.clone()
    } else if (initial_bounds) {
      this.bounds = new THREE.Box3(
        new THREE.Vector3(initial_bounds.min.x, initial_bounds.min.y, initial_bounds.min.z),
        new THREE.Vector3(initial_bounds.max.x, initial_bounds.max.y, initial_bounds.max.z)
      )
    } else {
      this.bounds = new THREE.Box3()
    }
  }

  /**
   * Auto-fit bounds to model's bounding box
   */
  public fit_to_model(model: THREE.Group | THREE.Mesh): void {
    this.bounds.setFromObject(model)
    this.update_helpers()
    this.emit_bounds_changed()
  }

  /**
   * Auto-fit bounds to array of objects
   */
  public fit_to_objects(objects: THREE.Object3D[]): void {
    this.bounds.makeEmpty()
    objects.forEach((obj) => {
      this.bounds.expandByObject(obj)
    })
    this.update_helpers()
    this.emit_bounds_changed()
  }

  /**
   * Finalize edit mode and return bounds (convenience method)
   * Exits edit mode and returns current bounds
   */
  public finalize(scene: THREE.Scene): SectionBoxBounds {
    this.exit_edit_mode(scene)
    return this.get_bounds()
  }

  /**
   * Enter edit mode: show visual helpers and enable interactions
   */
  public enter_edit_mode(
    scene: THREE.Scene,
    camera: THREE.Camera,
    domElement: HTMLElement,
    orbitControls?: any
  ): void {
    if (this.edit_mode) {
      console.warn('Already in edit mode')
      return
    }

    this.edit_mode = true
    this.orbit_controls = orbitControls

    // Show box wireframe
    this.box_helper = new THREE.Box3Helper(this.bounds, 0xff6b6b)
    scene.add(this.box_helper)

    // Create 6 plane handles (±X, ±Y, ±Z)
    const handle_configs: Array<['x' | 'y' | 'z', 'min' | 'max']> = [
      ['x', 'min'],
      ['x', 'max'],
      ['y', 'min'],
      ['y', 'max'],
      ['z', 'min'],
      ['z', 'max'],
    ]

    handle_configs.forEach(([axis, side]) => {
      const handle = new PlaneHandle(axis, side)
      handle.update_from_bounds(this.bounds)
      this.plane_handles.push(handle)
      scene.add(handle.mesh)
    })

    // Setup mouse interactions
    this.setup_interactions(camera, domElement)
  }

  /**
   * Exit edit mode: hide and cleanup all helpers
   */
  public exit_edit_mode(scene: THREE.Scene): void {
    if (!this.edit_mode) {
      return
    }

    this.edit_mode = false

    // Remove box helper
    if (this.box_helper) {
      scene.remove(this.box_helper)
      this.box_helper = undefined
    }

    // Remove and dispose plane handles
    this.plane_handles.forEach((handle) => {
      scene.remove(handle.mesh)
      handle.dispose()
    })
    this.plane_handles = []

    // Clean up event listeners
    this.event_listeners.forEach(({ element, type, handler }) => {
      element.removeEventListener(type, handler)
    })
    this.event_listeners = []
  }

  /**
   * Get current bounds in serializable format
   */
  public get_bounds(): SectionBoxBounds {
    return {
      min: {
        x: this.bounds.min.x,
        y: this.bounds.min.y,
        z: this.bounds.min.z,
      },
      max: {
        x: this.bounds.max.x,
        y: this.bounds.max.y,
        z: this.bounds.max.z,
      },
    }
  }

  /**
   * Set bounds programmatically
   */
  public set_bounds(bounds: SectionBoxBounds): void {
    this.bounds.min.set(bounds.min.x, bounds.min.y, bounds.min.z)
    this.bounds.max.set(bounds.max.x, bounds.max.y, bounds.max.z)
    this.update_helpers()
    this.emit_bounds_changed()
  }

  /**
   * Get bounds as THREE.Box3 (for clipping operations)
   */
  public get_box3(): THREE.Box3 {
    return this.bounds.clone()
  }

  /**
   * Check if currently in edit mode
   */
  public get is_editing(): boolean {
    return this.edit_mode
  }

  /**
   * Setup mouse interaction handlers for dragging handles
   */
  private setup_interactions(camera: THREE.Camera, domElement: HTMLElement): void {
    const raycaster = new THREE.Raycaster()
    const mouse = new THREE.Vector2()

    const on_pointer_down = (event: PointerEvent) => {
      if (!this.edit_mode) return

      // Convert to normalized device coordinates
      const rect = domElement.getBoundingClientRect()
      mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
      mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1

      // Raycast to check handle intersection
      raycaster.setFromCamera(mouse, camera)
      const handle_meshes = this.plane_handles.map((h) => h.mesh)
      const intersects = raycaster.intersectObjects(handle_meshes)

      if (intersects.length > 0) {
        // Find which handle was clicked
        this.active_handle = this.plane_handles.find((h) => h.mesh === intersects[0].object)

        if (this.active_handle) {
          const axis = this.active_handle['axis'] as 'x' | 'y' | 'z'
          const side = this.active_handle['side'] as 'min' | 'max'
          this.drag_start_value = this.bounds[side][axis]
          this.drag_start_mouse.copy(mouse)
          domElement.style.cursor = 'grabbing'

          // Disable orbit controls during drag
          if (this.orbit_controls) {
            this.orbit_controls.enabled = false
          }
        }
      }
    }

    const on_pointer_move = (event: PointerEvent) => {
      if (!this.edit_mode) return

      const rect = domElement.getBoundingClientRect()
      mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
      mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1

      if (this.active_handle) {
        // Calculate drag delta in screen space
        const delta_mouse = new THREE.Vector2()
        delta_mouse.subVectors(mouse, this.drag_start_mouse)

        // Convert to world space movement along handle axis
        const axis = this.active_handle['axis'] as 'x' | 'y' | 'z'
        const side = this.active_handle['side'] as 'min' | 'max'

        // Simple scaling factor for drag sensitivity
        const sensitivity = 10
        const delta_value =
          axis === 'x' ? delta_mouse.x * sensitivity : axis === 'y' ? delta_mouse.y * sensitivity : -delta_mouse.y * sensitivity

        const new_value = this.drag_start_value + delta_value

        // Update bounds
        this.bounds[side][axis] = new_value

        // Clamp to prevent inversion
        if (side === 'min' && this.bounds.min[axis] > this.bounds.max[axis]) {
          this.bounds.min[axis] = this.bounds.max[axis] - 0.1
        } else if (side === 'max' && this.bounds.max[axis] < this.bounds.min[axis]) {
          this.bounds.max[axis] = this.bounds.min[axis] + 0.1
        }

        // Update visuals
        this.update_helpers()

        // Emit change event
        this.emit_bounds_changed()
      } else {
        // Check for hover
        raycaster.setFromCamera(mouse, camera)
        const handle_meshes = this.plane_handles.map((h) => h.mesh)
        const intersects = raycaster.intersectObjects(handle_meshes)

        // Update hover states
        this.plane_handles.forEach((handle) => {
          const is_hovering = intersects.length > 0 && handle.mesh === intersects[0].object
          handle.set_hover(is_hovering)
        })

        domElement.style.cursor = intersects.length > 0 ? 'grab' : 'default'
      }
    }

    const on_pointer_up = () => {
      if (this.active_handle) {
        this.active_handle = undefined

        // Re-enable orbit controls
        if (this.orbit_controls) {
          this.orbit_controls.enabled = true
        }
      }
    }

    // Store listeners for cleanup
    this.event_listeners.push(
      { element: domElement, type: 'pointerdown', handler: on_pointer_down as EventListener },
      { element: domElement, type: 'pointermove', handler: on_pointer_move as EventListener },
      { element: domElement, type: 'pointerup', handler: on_pointer_up as EventListener }
    )

    domElement.addEventListener('pointerdown', on_pointer_down)
    domElement.addEventListener('pointermove', on_pointer_move)
    domElement.addEventListener('pointerup', on_pointer_up)
  }

  /**
   * Update visual helpers (box and handles) to match current bounds
   */
  private update_helpers(): void {
    if (this.box_helper) {
      this.box_helper.box.copy(this.bounds)
    }

    this.plane_handles.forEach((handle) => {
      handle.update_from_bounds(this.bounds)
    })
  }

  /**
   * Emit boundschanged event
   */
  private emit_bounds_changed(): void {
    this.dispatchEvent(
      new CustomEvent('boundschanged', {
        detail: { bounds: this.get_bounds() },
      })
    )
  }

  /**
   * Dispose gizmo resources
   */
  public dispose(): void {
    this.plane_handles.forEach((handle) => handle.dispose())
    this.plane_handles = []
    this.box_helper = undefined

    // Event listeners are cleaned up in exit_edit_mode
    // But ensure cleanup if dispose is called directly
    if (this.event_listeners.length > 0) {
      this.event_listeners.forEach(({ element, type, handler }) => {
        element.removeEventListener(type, handler)
      })
      this.event_listeners = []
    }
  }
}
