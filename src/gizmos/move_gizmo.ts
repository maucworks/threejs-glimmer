import * as THREE from 'three'

/**
 * MoveGizmo - Interactive 3D translation gizmo
 *
 * Provides visual arrows for moving objects along X, Y, Z axes.
 * Emits 'move' events during dragging.
 *
 * Events:
 * - 'movestart': Fired when drag starts
 *   detail: { object: THREE.Object3D, axis: 'x' | 'y' | 'z' }
 * - 'move': Fired during dragging
 *   detail: { object: THREE.Object3D, position: THREE.Vector3, delta: THREE.Vector3 }
 * - 'moveend': Fired when drag ends
 *   detail: { object: THREE.Object3D, position: THREE.Vector3 }
 *
 * Usage:
 * ```typescript
 * const gizmo = new MoveGizmo()
 * gizmo.attach(object)
 * gizmo.enable(scene, camera, domElement)
 *
 * gizmo.addEventListener('move', (e) => {
 *   console.log('New position:', e.detail.position)
 * })
 * ```
 */
export class MoveGizmo extends EventTarget {
  private target_object?: THREE.Object3D
  private gizmo_group: THREE.Group
  private axis_arrows: Map<string, THREE.Mesh> = new Map()
  private enabled: boolean = false
  private active_axis?: string
  private drag_start_position: THREE.Vector3 = new THREE.Vector3()
  private drag_start_intersection: THREE.Vector3 = new THREE.Vector3()
  private drag_start_mouse: THREE.Vector2 = new THREE.Vector2()
  private camera?: THREE.Camera
  private dom_element?: HTMLElement
  private plane_normal: THREE.Vector3 = new THREE.Vector3()
  private plane: THREE.Plane = new THREE.Plane()
  private raycaster: THREE.Raycaster = new THREE.Raycaster()
  private orbit_controls?: any
  private event_listeners: Array<{
    element: HTMLElement
    type: string
    handler: EventListener
  }> = []

  // Axis colors
  private static AXIS_COLORS = {
    x: 0xff0000, // Red
    y: 0x00ff00, // Green
    z: 0x0000ff, // Blue
  }

  constructor() {
    super()
    this.gizmo_group = new THREE.Group()
    this.gizmo_group.name = 'MoveGizmo'
    this.create_gizmo()
  }

  /**
   * Create the visual gizmo (3 arrows for X, Y, Z)
   */
  private create_gizmo(): void {
    const arrow_length = 1
    const arrow_radius = 0.02
    const cone_length = 0.2
    const cone_radius = 0.05

    // Create arrows for each axis
    const axes: Array<{ name: string; color: number }> = [
      { name: 'x', color: MoveGizmo.AXIS_COLORS.x },
      { name: 'y', color: MoveGizmo.AXIS_COLORS.y },
      { name: 'z', color: MoveGizmo.AXIS_COLORS.z },
    ]

    axes.forEach(({ name, color }) => {
      const arrow_group = new THREE.Group()
      arrow_group.name = `axis_${name}`

      // Shaft
      const shaft_geometry = new THREE.CylinderGeometry(arrow_radius, arrow_radius, arrow_length, 8)
      const shaft_material = new THREE.MeshBasicMaterial({ color, toneMapped: false, depthTest: false, depthWrite: false })
      const shaft = new THREE.Mesh(shaft_geometry, shaft_material)
      shaft.renderOrder = 999

      // Cone (arrowhead)
      const cone_geometry = new THREE.ConeGeometry(cone_radius, cone_length, 8)
      const cone_material = new THREE.MeshBasicMaterial({ color, toneMapped: false, depthTest: false, depthWrite: false })
      const cone = new THREE.Mesh(cone_geometry, cone_material)
      cone.renderOrder = 999

      // Position and orient based on axis
      if (name === 'x') {
        shaft.rotation.z = -Math.PI / 2
        shaft.position.x = arrow_length / 2
        cone.rotation.z = -Math.PI / 2
        cone.position.x = arrow_length + cone_length / 2
      } else if (name === 'y') {
        shaft.position.y = arrow_length / 2
        cone.position.y = arrow_length + cone_length / 2
      } else if (name === 'z') {
        shaft.rotation.x = Math.PI / 2
        shaft.position.z = arrow_length / 2
        cone.rotation.x = Math.PI / 2
        cone.position.z = arrow_length + cone_length / 2
      }

      arrow_group.add(shaft)
      arrow_group.add(cone)
      arrow_group.userData.axis = name

      this.axis_arrows.set(name, arrow_group as any)
      this.gizmo_group.add(arrow_group)
    })
  }

  /**
   * Attach gizmo to target object
   */
  public attach(object: THREE.Object3D): void {
    this.target_object = object

    if (object.parent) {
      // Position gizmo at object's world position
      const world_position = new THREE.Vector3()
      object.getWorldPosition(world_position)
      this.gizmo_group.position.copy(world_position)
    }
  }

  /**
   * Detach gizmo from current object
   */
  public detach(): void {
    this.target_object = undefined
  }

  /**
   * Enable gizmo interactions
   */
  public enable(scene: THREE.Scene, camera: THREE.Camera, domElement: HTMLElement, orbitControls?: any): void {
    if (this.enabled) {
      console.warn('MoveGizmo already enabled')
      return
    }

    this.enabled = true
    this.camera = camera
    this.dom_element = domElement
    this.orbit_controls = orbitControls

    // Add gizmo to scene
    scene.add(this.gizmo_group)

    // Add event listeners
    const mousedown_handler = this.on_mouse_down.bind(this) as EventListener
    const mousemove_handler = this.on_mouse_move.bind(this) as EventListener
    const mouseup_handler = this.on_mouse_up.bind(this) as EventListener

    domElement.addEventListener('mousedown', mousedown_handler)
    domElement.addEventListener('mousemove', mousemove_handler)
    domElement.addEventListener('mouseup', mouseup_handler)

    this.event_listeners.push(
      { element: domElement, type: 'mousedown', handler: mousedown_handler },
      { element: domElement, type: 'mousemove', handler: mousemove_handler },
      { element: domElement, type: 'mouseup', handler: mouseup_handler }
    )
  }

  /**
   * Disable gizmo interactions and remove from scene
   */
  public disable(scene: THREE.Scene): void {
    if (!this.enabled) return

    this.enabled = false
    this.active_axis = undefined

    // Remove from scene
    scene.remove(this.gizmo_group)

    // Remove event listeners
    this.event_listeners.forEach(({ element, type, handler }) => {
      element.removeEventListener(type, handler)
    })
    this.event_listeners = []

    // Re-enable orbit controls
    if (this.orbit_controls) {
      this.orbit_controls.enabled = true
    }
  }

  /**
   * Update gizmo position to match target object
   */
  public update(): void {
    if (!this.target_object) return

    const world_position = new THREE.Vector3()
    this.target_object.getWorldPosition(world_position)
    this.gizmo_group.position.copy(world_position)
  }

  /**
   * Mouse down handler - detect axis selection
   */
  private on_mouse_down(event: MouseEvent): void {
    if (!this.camera || !this.dom_element || !this.target_object) return

    // Raycast against gizmo arrows
    const rect = this.dom_element.getBoundingClientRect()
    const mouse = new THREE.Vector2()
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1

    this.raycaster.setFromCamera(mouse, this.camera)
    const intersects = this.raycaster.intersectObjects(this.gizmo_group.children, true)

    if (intersects.length > 0) {
      // Find which axis was clicked
      let clicked_axis = intersects[0].object.parent?.userData.axis
      if (!clicked_axis) {
        clicked_axis = intersects[0].object.userData.axis
      }

      if (clicked_axis) {
        this.active_axis = clicked_axis
        this.drag_start_mouse.set(mouse.x, mouse.y)
        this.drag_start_position.copy(this.target_object.position)

        // Setup drag plane
        this.setup_drag_plane(clicked_axis)

        // Calculate initial intersection point on drag plane
        this.raycaster.setFromCamera(mouse, this.camera)
        const initial_intersection = new THREE.Vector3()
        this.raycaster.ray.intersectPlane(this.plane, initial_intersection)
        if (initial_intersection) {
          this.drag_start_intersection.copy(initial_intersection)
        }

        // Disable orbit controls during drag
        if (this.orbit_controls) {
          this.orbit_controls.enabled = false
        }

        // Emit movestart event
        this.dispatchEvent(
          new CustomEvent('movestart', {
            detail: { object: this.target_object, axis: clicked_axis },
          })
        )

        event.stopPropagation()
      }
    }
  }

  /**
   * Setup drag plane based on active axis
   */
  private setup_drag_plane(axis: string): void {
    if (!this.camera || !this.target_object) return

    const camera_direction = new THREE.Vector3()
    this.camera.getWorldDirection(camera_direction)

    // Create a plane perpendicular to camera, containing the axis direction
    if (axis === 'x') {
      this.plane_normal.set(0, camera_direction.y, camera_direction.z).normalize()
    } else if (axis === 'y') {
      this.plane_normal.set(camera_direction.x, 0, camera_direction.z).normalize()
    } else if (axis === 'z') {
      this.plane_normal.set(camera_direction.x, camera_direction.y, 0).normalize()
    }

    this.plane.setFromNormalAndCoplanarPoint(this.plane_normal, this.gizmo_group.position)
  }

  /**
   * Mouse move handler - perform drag
   */
  private on_mouse_move(event: MouseEvent): void {
    if (!this.active_axis || !this.camera || !this.dom_element || !this.target_object) return

    const rect = this.dom_element.getBoundingClientRect()
    const mouse = new THREE.Vector2()
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1

    // Raycast against drag plane
    this.raycaster.setFromCamera(mouse, this.camera)
    const intersection_point = new THREE.Vector3()
    this.raycaster.ray.intersectPlane(this.plane, intersection_point)

    if (intersection_point) {
      // Calculate delta from drag start intersection point
      const delta = intersection_point.clone().sub(this.drag_start_intersection)

      // Constrain to active axis
      const constrained_delta = new THREE.Vector3()
      if (this.active_axis === 'x') {
        constrained_delta.set(delta.x, 0, 0)
      } else if (this.active_axis === 'y') {
        constrained_delta.set(0, delta.y, 0)
      } else if (this.active_axis === 'z') {
        constrained_delta.set(0, 0, delta.z)
      }

      // Update object position
      const new_position = this.drag_start_position.clone().add(constrained_delta)
      this.target_object.position.copy(new_position)

      // Update gizmo position
      this.update()

      // Emit move event
      this.dispatchEvent(
        new CustomEvent('move', {
          detail: {
            object: this.target_object,
            position: new_position.clone(),
            delta: constrained_delta.clone(),
          },
        })
      )
    }

    event.stopPropagation()
  }

  /**
   * Mouse up handler - end drag
   */
  private on_mouse_up(event: MouseEvent): void {
    if (!this.active_axis || !this.target_object) return

    // Re-enable orbit controls
    if (this.orbit_controls) {
      this.orbit_controls.enabled = true
    }

    // Emit moveend event
    this.dispatchEvent(
      new CustomEvent('moveend', {
        detail: {
          object: this.target_object,
          position: this.target_object.position.clone(),
        },
      })
    )

    this.active_axis = undefined
    event.stopPropagation()
  }

  /**
   * Dispose resources
   */
  public dispose(): void {
    this.axis_arrows.forEach((arrow) => {
      arrow.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh
          mesh.geometry.dispose()
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((mat) => mat.dispose())
          } else {
            mesh.material.dispose()
          }
        }
      })
    })

    this.axis_arrows.clear()
  }
}
