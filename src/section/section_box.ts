import * as THREE from 'three'
import { Brush, Evaluator, INTERSECTION } from 'three-bvh-csg'
import { PlaneHandle } from './plane_handle'

export interface SectionBoxBounds {
  min: { x: number; y: number; z: number }
  max: { x: number; y: number; z: number }
}

/**
 * Interactive section box for architectural cutting.
 * Uses CSG INTERSECTION operation to show only geometry inside the box.
 * Provides 6 draggable plane handles for interactive editing.
 */
export class SectionBox extends EventTarget {
  private bounds: THREE.Box3
  private evaluator: Evaluator
  private box_helper?: THREE.Box3Helper
  private plane_handles: PlaneHandle[] = []
  private edit_mode: boolean = false
  private active_handle?: PlaneHandle
  private drag_start_value: number = 0
  private drag_start_mouse: THREE.Vector2 = new THREE.Vector2()
  private orbit_controls?: any

  constructor(initial_bounds?: SectionBoxBounds) {
    super()

    // Initialize evaluator
    this.evaluator = new Evaluator()
    this.evaluator.useGroups = true

    // Initialize bounds
    if (initial_bounds) {
      this.bounds = new THREE.Box3(
        new THREE.Vector3(initial_bounds.min.x, initial_bounds.min.y, initial_bounds.min.z),
        new THREE.Vector3(initial_bounds.max.x, initial_bounds.max.y, initial_bounds.max.z)
      )
    } else {
      this.bounds = new THREE.Box3()
    }
  }

  /**
   * Creates an invisible box brush for CSG operations
   */
  private create_box_brush(): Brush {
    const size = new THREE.Vector3()
    this.bounds.getSize(size)

    const center = new THREE.Vector3()
    this.bounds.getCenter(center)

    const geometry = new THREE.BoxGeometry(size.x, size.y, size.z)
    
    // Translate geometry to center position
    geometry.translate(center.x, center.y, center.z)
    
    const brush = new Brush(geometry)
    brush.updateMatrixWorld()

    return brush
  }

  /**
   * Applies section box to a model using INTERSECTION operation.
   * Returns a new Group containing sectioned meshes.
   * 
   * IMPORTANT: This method uses CSG (Constructive Solid Geometry) operations which require
   * proper geometry transformation handling:
   * 
   * 1. **Geometry Cloning**: Each mesh geometry MUST be cloned before applying transforms.
   *    The `applyMatrix4()` method modifies geometry in-place, which would destroy the 
   *    original mesh geometry if not cloned first.
   * 
   * 2. **World Space Transformation**: Both the mesh brush and box brush operate in world space.
   *    - Mesh geometries are transformed using their `matrixWorld` to position them correctly
   *    - Box brush geometry is translated to the section box center position
   * 
   * 3. **CSG INTERSECTION**: Uses the INTERSECTION operation which returns only the geometry
   *    that exists inside BOTH the mesh AND the section box.
   * 
   * @param model - A THREE.Mesh or THREE.Group containing meshes to section
   * @returns A THREE.Group containing the sectioned mesh results (may be empty if no intersection)
   * 
   * @example
   * ```typescript
   * const section_box = new SectionBox({ min: {x: -10, y: 0, z: -10}, max: {x: 10, y: 5, z: 10} })
   * const sectioned_result = section_box.apply_to_model(my_model)
   * scene.add(sectioned_result)
   * ```
   */
  apply_to_model(model: THREE.Group | THREE.Mesh): THREE.Group {
    const result_group = new THREE.Group()
    const box_brush = this.create_box_brush()

    // Process each mesh individually
    const meshes: THREE.Mesh[] = []
    if (model instanceof THREE.Mesh) {
      meshes.push(model)
    } else {
      model.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          meshes.push(child)
        }
      })
    }

    for (let i = 0; i < meshes.length; i++) {
      const mesh = meshes[i]

      try {
        // CRITICAL: Clone geometry to avoid modifying the original mesh.
        // applyMatrix4() transforms geometry in-place, so without cloning,
        // the original mesh would be permanently modified and subsequent
        // operations would fail or produce incorrect results.
        const cloned_geometry = mesh.geometry.clone()
        
        // Create brush for this mesh with world-transformed geometry
        const mesh_brush = new Brush(cloned_geometry, mesh.material)
        
        // Apply world transformation to position the geometry correctly in world space
        mesh_brush.applyMatrix4(mesh.matrixWorld)
        mesh_brush.updateMatrixWorld()

        // INTERSECTION = show only what's INSIDE the box
        const sectioned_mesh = this.evaluator.evaluate(mesh_brush, box_brush, INTERSECTION)

        if (sectioned_mesh && sectioned_mesh.geometry.attributes.position.count > 0) {
          result_group.add(sectioned_mesh)
        }
      } catch (error) {
        console.warn(`Failed to section mesh ${i + 1}:`, error)
      }
    }

    this.dispatchEvent(
      new CustomEvent('sectionapplied', {
        detail: { bounds: this.get_bounds(), result: result_group }
      })
    )

    return result_group
  }

  /**
   * Auto-fits the section box to the model's bounding box
   */
  fit_to_model(model: THREE.Group | THREE.Mesh) {
    this.bounds.setFromObject(model)
    this.update_helpers()

    this.dispatchEvent(
      new CustomEvent('boundschanged', {
        detail: { bounds: this.get_bounds() }
      })
    )
  }

  /**
   * Enters edit mode: shows box helper and draggable plane handles
   */
  enter_edit_mode(scene: THREE.Scene, camera: THREE.Camera, domElement: HTMLElement, orbitControls?: any) {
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
      ['z', 'max']
    ]

    handle_configs.forEach(([axis, side]) => {
      const handle = new PlaneHandle(axis, side)
      handle.update_from_bounds(this.bounds)
      this.plane_handles.push(handle)
      scene.add(handle.mesh)
    })

    // Setup interaction handlers
    this.setup_interactions(camera, domElement)
  }

  /**
   * Exits edit mode: hides and cleans up all helpers and handles
   */
  exit_edit_mode(scene: THREE.Scene) {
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
  }

  /**
   * Sets up mouse interaction for dragging handles
   */
  private setup_interactions(camera: THREE.Camera, domElement: HTMLElement) {
    const raycaster = new THREE.Raycaster()
    const mouse = new THREE.Vector2()

    const on_pointer_down = (event: PointerEvent) => {
      if (!this.edit_mode) return

      // Convert mouse to normalized device coordinates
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
        const delta_value = axis === 'x' ? delta_mouse.x * sensitivity : axis === 'y' ? -delta_mouse.y * sensitivity : delta_mouse.y * sensitivity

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
        this.dispatchEvent(
          new CustomEvent('boundschanged', {
            detail: { bounds: this.get_bounds() }
          })
        )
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
        domElement.style.cursor = 'default'
        
        // Re-enable orbit controls
        if (this.orbit_controls) {
          this.orbit_controls.enabled = true
        }
      }
    }

    // Add event listeners
    domElement.addEventListener('pointerdown', on_pointer_down)
    domElement.addEventListener('pointermove', on_pointer_move)
    domElement.addEventListener('pointerup', on_pointer_up)
  }

  /**
   * Updates box helper and plane handle positions
   */
  private update_helpers() {
    if (this.box_helper) {
      this.box_helper.box.copy(this.bounds)
    }

    this.plane_handles.forEach((handle) => {
      handle.update_from_bounds(this.bounds)
    })
  }

  /**
   * Returns serializable bounds for storage in story slides
   */
  get_bounds(): SectionBoxBounds {
    return {
      min: {
        x: this.bounds.min.x,
        y: this.bounds.min.y,
        z: this.bounds.min.z
      },
      max: {
        x: this.bounds.max.x,
        y: this.bounds.max.y,
        z: this.bounds.max.z
      }
    }
  }

  /**
   * Sets bounds from serialized data
   */
  set_bounds(bounds: SectionBoxBounds) {
    this.bounds.min.set(bounds.min.x, bounds.min.y, bounds.min.z)
    this.bounds.max.set(bounds.max.x, bounds.max.y, bounds.max.z)
    this.update_helpers()

    this.dispatchEvent(
      new CustomEvent('boundschanged', {
        detail: { bounds: this.get_bounds() }
      })
    )
  }

  /**
   * Returns the current bounds as THREE.Box3
   */
  get_box3(): THREE.Box3 {
    return this.bounds.clone()
  }

  /**
   * Cleanup
   */
  dispose() {
    this.plane_handles.forEach((handle) => handle.dispose())
    this.plane_handles = []

    if (this.box_helper) {
      this.box_helper = undefined
    }
  }
}
