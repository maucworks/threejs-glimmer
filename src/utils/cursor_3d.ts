import * as THREE from 'three'

/**
 * Cursor3D - Visual indicator for 3D surface positions
 *
 * Displays a sphere and arrow (normal) at the raycast hit position.
 * Color feedback:
 * - Green (0x00ff00): Ready to place
 * - Yellow (0xffff00): Near existing anchor
 * - Red (0xff0000): Invalid placement
 */
export class Cursor3D {
  private group: THREE.Group
  private sphere: THREE.Mesh
  private arrow: THREE.ArrowHelper
  private scene: THREE.Scene
  private is_enabled: boolean = false

  // Visual parameters
  private readonly SPHERE_RADIUS = 0.1
  private readonly ARROW_LENGTH = 0.5
  private readonly ARROW_HEAD_LENGTH = 0.15
  private readonly ARROW_HEAD_WIDTH = 0.1

  constructor(scene: THREE.Scene) {
    this.scene = scene
    this.group = new THREE.Group()
    this.group.name = 'cursor_3d'
    this.group.visible = false

    // Create sphere geometry
    const sphere_geometry = new THREE.SphereGeometry(this.SPHERE_RADIUS, 16, 16)
    const sphere_material = new THREE.MeshBasicMaterial({
      color: 0x00ff00,
      transparent: true,
      opacity: 0.7,
      depthTest: false,
    })
    this.sphere = new THREE.Mesh(sphere_geometry, sphere_material)
    this.group.add(this.sphere)

    // Create arrow (normal indicator)
    this.arrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 0, 0),
      this.ARROW_LENGTH,
      0x00ff00,
      this.ARROW_HEAD_LENGTH,
      this.ARROW_HEAD_WIDTH
    )
    this.group.add(this.arrow)

    this.scene.add(this.group)
  }

  /**
   * Enable the 3D cursor (make it visible)
   */
  enable(): void {
    this.is_enabled = true
    this.group.visible = true
  }

  /**
   * Disable the 3D cursor (hide it)
   */
  disable(): void {
    this.is_enabled = false
    this.group.visible = false
  }

  /**
   * Check if cursor is enabled
   */
  get enabled(): boolean {
    return this.is_enabled
  }

  /**
   * Update cursor position and normal from raycaster intersection
   * @param intersection - Three.js Intersection object from raycaster
   */
  update(intersection: THREE.Intersection | null): void {
    if (!intersection || !this.is_enabled) {
      this.group.visible = false
      return
    }

    this.group.visible = true

    // Update position
    this.sphere.position.copy(intersection.point)
    this.arrow.position.copy(intersection.point)

    // Update normal (arrow direction)
    if (intersection.face && intersection.face.normal) {
      const normal = intersection.face.normal.clone()
      // Transform normal to world space
      const object = intersection.object as THREE.Mesh
      if (object.matrixWorld) {
        normal.transformDirection(object.matrixWorld)
      }
      this.arrow.setDirection(normal)
    }
  }

  /**
   * Set cursor color for visual feedback
   * @param color - Color (0x00ff00 = green/ready, 0xffff00 = yellow/warning, 0xff0000 = red/invalid)
   */
  set_color(color: number): void {
    const material = this.sphere.material as THREE.MeshBasicMaterial
    material.color.setHex(color)
    this.arrow.setColor(color)
  }

  /**
   * Dispose of cursor resources
   */
  dispose(): void {
    this.scene.remove(this.group)
    this.sphere.geometry.dispose()
    ;(this.sphere.material as THREE.Material).dispose()
    this.arrow.dispose()
  }
}
