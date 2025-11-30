import * as THREE from 'three'

/**
 * Interactive drag handle for a single plane of the section box.
 * Each handle is a visual gizmo (cone) that can be dragged along its axis normal.
 */
export class PlaneHandle {
  mesh: THREE.Mesh
  private axis: 'x' | 'y' | 'z'
  private side: 'min' | 'max'

  constructor(axis: 'x' | 'y' | 'z', side: 'min' | 'max') {
    this.axis = axis
    this.side = side
    this.mesh = this.create_gizmo()
  }

  /**
   * Creates the visual gizmo mesh (cone arrow)
   */
  private create_gizmo(): THREE.Mesh {
    const geometry = new THREE.ConeGeometry(0.15, 0.4, 8)
    const material = new THREE.MeshBasicMaterial({
      color: this.get_axis_color(),
      transparent: true,
      opacity: 0.8,
      depthTest: false,
      depthWrite: false
    })

    const mesh = new THREE.Mesh(geometry, material)
    mesh.renderOrder = 999 // Render on top
    return mesh
  }

  /**
   * Returns color based on axis (X=red, Y=green, Z=blue)
   */
  private get_axis_color(): number {
    switch (this.axis) {
      case 'x':
        return 0xff0000
      case 'y':
        return 0x00ff00
      case 'z':
        return 0x0000ff
    }
  }

  /**
   * Updates the handle position based on current section box bounds
   */
  update_from_bounds(bounds: THREE.Box3) {
    const center = new THREE.Vector3()
    bounds.getCenter(center)

    // Position handle at the center of the corresponding box face
    const pos = new THREE.Vector3()

    if (this.axis === 'x') {
      pos.x = this.side === 'min' ? bounds.min.x : bounds.max.x
      pos.y = center.y
      pos.z = center.z
    } else if (this.axis === 'y') {
      pos.x = center.x
      pos.y = this.side === 'min' ? bounds.min.y : bounds.max.y
      pos.z = center.z
    } else {
      // z axis
      pos.x = center.x
      pos.y = center.y
      pos.z = this.side === 'min' ? bounds.min.z : bounds.max.z
    }

    this.mesh.position.copy(pos)

    // Orient cone along normal direction
    const normal = this.get_normal()
    this.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal)
  }

  /**
   * Returns the normal vector for this handle's plane
   */
  get_normal(): THREE.Vector3 {
    const dir = this.side === 'min' ? -1 : 1

    if (this.axis === 'x') return new THREE.Vector3(dir, 0, 0)
    if (this.axis === 'y') return new THREE.Vector3(0, dir, 0)
    return new THREE.Vector3(0, 0, dir)
  }

  /**
   * Projects a world-space delta vector onto this handle's axis
   */
  project_delta(delta_world: THREE.Vector3): number {
    return delta_world[this.axis]
  }

  /**
   * Sets the hover state (visual feedback)
   */
  set_hover(is_hovering: boolean) {
    const material = this.mesh.material as THREE.MeshBasicMaterial
    material.opacity = is_hovering ? 1.0 : 0.8
  }

  /**
   * Cleans up geometry and material
   */
  dispose() {
    this.mesh.geometry.dispose()
    ;(this.mesh.material as THREE.Material).dispose()
  }
}
