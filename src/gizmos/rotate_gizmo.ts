import * as THREE from 'three'

/**
 * RotateGizmo - Interactive 3D rotation gizmo
 *
 * Provides visual rings for rotating objects around X, Y, Z axes.
 * Emits 'rotate' events during dragging.
 *
 * Events:
 * - 'rotatestart': Fired when drag starts
 *   detail: { object: THREE.Object3D, axis: 'x' | 'y' | 'z' }
 * - 'rotate': Fired during dragging
 *   detail: { object: THREE.Object3D, rotation: THREE.Euler, delta: number }
 * - 'rotateend': Fired when drag ends
 *   detail: { object: THREE.Object3D, rotation: THREE.Euler }
 *
 * Usage:
 * ```typescript
 * const gizmo = new RotateGizmo()
 * gizmo.attach(object)
 * gizmo.enable(scene, camera, domElement)
 *
 * gizmo.addEventListener('rotate', (e) => {
 *   console.log('New rotation:', e.detail.rotation)
 * })
 * ```
 */
export class RotateGizmo extends EventTarget {
  private target_object?: THREE.Object3D
  private gizmo_group: THREE.Group
  private axis_rings: Map<string, THREE.Mesh> = new Map()
  private enabled: boolean = false
  private active_axis?: string
  private drag_start_rotation: THREE.Euler = new THREE.Euler()
  private drag_start_angle: number = 0
  private camera?: THREE.Camera
  private dom_element?: HTMLElement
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
    this.gizmo_group.name = 'RotateGizmo'
    this.create_gizmo()
  }

  /**
   * Create the visual gizmo (3 rotation rings for X, Y, Z)
   */
  private create_gizmo(): void {
    const ring_radius = 1
    const tube_radius = 0.02
    const segments = 64

    // Create rings for each axis
    const axes: Array<{ name: string; color: number; rotation: THREE.Euler }> = [
      { name: 'x', color: RotateGizmo.AXIS_COLORS.x, rotation: new THREE.Euler(0, Math.PI / 2, 0) },
      { name: 'y', color: RotateGizmo.AXIS_COLORS.y, rotation: new THREE.Euler(Math.PI / 2, 0, 0) },
      { name: 'z', color: RotateGizmo.AXIS_COLORS.z, rotation: new THREE.Euler(0, 0, 0) },
    ]

    axes.forEach(({ name, color, rotation }) => {
      const ring_geometry = new THREE.TorusGeometry(ring_radius, tube_radius, 16, segments)
      const ring_material = new THREE.MeshBasicMaterial({
        color,
        toneMapped: false,
        transparent: true,
        opacity: 0.8,
        depthTest: false,
        depthWrite: false,
      })
      const ring = new THREE.Mesh(ring_geometry, ring_material)
      ring.rotation.copy(rotation)
      ring.name = `axis_${name}`
      ring.userData.axis = name
      ring.renderOrder = 999

      this.axis_rings.set(name, ring)
      this.gizmo_group.add(ring)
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
      console.warn('RotateGizmo already enabled')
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
   * Mouse down handler - detect ring selection
   */
  private on_mouse_down(event: MouseEvent): void {
    if (!this.camera || !this.dom_element || !this.target_object) return

    // Raycast against gizmo rings
    const rect = this.dom_element.getBoundingClientRect()
    const mouse = new THREE.Vector2()
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1

    this.raycaster.setFromCamera(mouse, this.camera)
    const intersects = this.raycaster.intersectObjects(this.gizmo_group.children, true)

    if (intersects.length > 0) {
      // Find which axis was clicked
      const clicked_axis = intersects[0].object.userData.axis

      if (clicked_axis) {
        this.active_axis = clicked_axis
        this.drag_start_rotation.copy(this.target_object.rotation)
        this.drag_start_angle = this.get_mouse_angle(mouse, clicked_axis)

        // Disable orbit controls during drag
        if (this.orbit_controls) {
          this.orbit_controls.enabled = false
        }

        // Highlight active ring
        const ring = this.axis_rings.get(clicked_axis)
        if (ring) {
          ;(ring.material as THREE.MeshBasicMaterial).opacity = 1.0
        }

        // Emit rotatestart event
        this.dispatchEvent(
          new CustomEvent('rotatestart', {
            detail: { object: this.target_object, axis: clicked_axis },
          })
        )

        event.stopPropagation()
      }
    }
  }

  /**
   * Get angle of mouse position around rotation axis
   */
  private get_mouse_angle(mouse: THREE.Vector2, axis: string): number {
    if (!this.camera) return 0

    this.raycaster.setFromCamera(mouse, this.camera)

    // Get camera direction
    const camera_direction = new THREE.Vector3()
    this.camera.getWorldDirection(camera_direction)

    // Create plane perpendicular to rotation axis
    let plane_normal = new THREE.Vector3()
    if (axis === 'x') {
      plane_normal.set(1, 0, 0)
    } else if (axis === 'y') {
      plane_normal.set(0, 1, 0)
    } else if (axis === 'z') {
      plane_normal.set(0, 0, 1)
    }

    const plane = new THREE.Plane()
    plane.setFromNormalAndCoplanarPoint(plane_normal, this.gizmo_group.position)

    // Intersect ray with plane
    const intersection = new THREE.Vector3()
    this.raycaster.ray.intersectPlane(plane, intersection)

    if (intersection) {
      // Calculate angle from gizmo center
      const delta = intersection.clone().sub(this.gizmo_group.position)
      
      if (axis === 'x') {
        return Math.atan2(delta.z, delta.y)
      } else if (axis === 'y') {
        return Math.atan2(delta.x, delta.z)
      } else {
        return Math.atan2(delta.y, delta.x)
      }
    }

    return 0
  }

  /**
   * Mouse move handler - perform rotation
   */
  private on_mouse_move(event: MouseEvent): void {
    if (!this.active_axis || !this.camera || !this.dom_element || !this.target_object) return

    const rect = this.dom_element.getBoundingClientRect()
    const mouse = new THREE.Vector2()
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1

    // Get current angle
    const current_angle = this.get_mouse_angle(mouse, this.active_axis)
    const delta_angle = current_angle - this.drag_start_angle

    // Apply rotation
    const new_rotation = this.drag_start_rotation.clone()
    if (this.active_axis === 'x') {
      new_rotation.x += delta_angle
    } else if (this.active_axis === 'y') {
      new_rotation.y += delta_angle
    } else if (this.active_axis === 'z') {
      new_rotation.z += delta_angle
    }

    this.target_object.rotation.copy(new_rotation)

    // Emit rotate event
    this.dispatchEvent(
      new CustomEvent('rotate', {
        detail: {
          object: this.target_object,
          rotation: new_rotation.clone(),
          delta: delta_angle,
        },
      })
    )

    event.stopPropagation()
  }

  /**
   * Mouse up handler - end rotation
   */
  private on_mouse_up(event: MouseEvent): void {
    if (!this.active_axis || !this.target_object) return

    // Reset ring opacity
    const ring = this.axis_rings.get(this.active_axis)
    if (ring) {
      ;(ring.material as THREE.MeshBasicMaterial).opacity = 0.8
    }

    // Re-enable orbit controls
    if (this.orbit_controls) {
      this.orbit_controls.enabled = true
    }

    // Emit rotateend event
    this.dispatchEvent(
      new CustomEvent('rotateend', {
        detail: {
          object: this.target_object,
          rotation: this.target_object.rotation.clone(),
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
    this.axis_rings.forEach((ring) => {
      ring.geometry.dispose()
      if (Array.isArray(ring.material)) {
        ring.material.forEach((mat) => mat.dispose())
      } else {
        ring.material.dispose()
      }
    })

    this.axis_rings.clear()
  }
}
