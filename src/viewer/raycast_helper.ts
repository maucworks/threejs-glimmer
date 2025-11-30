import * as THREE from 'three'

/**
 * Helper utility for performing raycasts from mouse events.
 * Converts mouse coordinates to normalized device coordinates and performs raycasting.
 *
 * Usage:
 * ```typescript
 * const helper = new RaycastHelper(camera, renderer.domElement, scene.children);
 * const intersection = helper.raycast_from_event(mouseEvent);
 * ```
 */
export class RaycastHelper {
  private raycaster: THREE.Raycaster
  private camera: THREE.Camera
  private canvas: HTMLElement
  private default_targets: THREE.Object3D[]

  /**
   * Create a new RaycastHelper.
   * @param camera - The camera to raycast from
   * @param canvas - The canvas element (for coordinate conversion)
   * @param default_targets - Default objects to raycast against
   */
  constructor(camera: THREE.Camera, canvas: HTMLElement, default_targets: THREE.Object3D[]) {
    this.raycaster = new THREE.Raycaster()
    this.camera = camera
    this.canvas = canvas
    this.default_targets = default_targets
  }

  /**
   * Perform a raycast from a mouse event to intersect scene objects.
   * @param event - Mouse event (click, mousemove, etc.)
   * @param objects - Optional array of objects to raycast against (defaults to constructor targets)
   * @param filter_meshes - Whether to filter results to only mesh objects (default: true)
   * @returns First intersection result, or null if no hit
   */
  public raycast_from_event(
    event: MouseEvent,
    objects?: THREE.Object3D[],
    filter_meshes = true
  ): THREE.Intersection | null {
    const rect = this.canvas.getBoundingClientRect()
    const mouse = new THREE.Vector2()
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1

    this.raycaster.setFromCamera(mouse, this.camera)
    const targets = objects ?? this.default_targets
    const intersections = this.raycaster.intersectObjects(targets, true)

    if (filter_meshes) {
      // Filter out non-mesh objects (like helpers, lights, etc.)
      const valid_intersections = intersections.filter((i) => (i.object as THREE.Mesh).isMesh)
      return valid_intersections.length > 0 ? valid_intersections[0] : null
    }

    return intersections.length > 0 ? intersections[0] : null
  }

  /**
   * Get the underlying raycaster for advanced use cases.
   * @returns The THREE.Raycaster instance
   */
  public get_raycaster(): THREE.Raycaster {
    return this.raycaster
  }
}
