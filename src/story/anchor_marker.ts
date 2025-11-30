import * as THREE from 'three'

/**
 * Visual states for anchor markers
 */
export enum AnchorMarkerState {
  DEFAULT = 0xff8800, // Orange - default state
  HOVER = 0xffff00, // Yellow - hover state
  SELECTED = 0x00ff00, // Green - selected state
}

/**
 * AnchorMarker - Visual representation of a single 3D annotation anchor
 *
 * Displays a sphere at the anchor position with a line connecting to the label.
 * Supports different visual states (default, hover, selected).
 */
export class AnchorMarker {
  private group: THREE.Group
  private sphere: THREE.Mesh
  private line?: THREE.Line
  private _state: AnchorMarkerState = AnchorMarkerState.DEFAULT
  private _is_visible: boolean = true

  // Visual parameters
  private readonly SPHERE_RADIUS = 0.15
  private readonly LINE_WIDTH = 2

  public readonly id: string
  public readonly position: THREE.Vector3

  /**
   * Create a new anchor marker
   * @param id - Unique identifier for this anchor
   * @param position - World position of the anchor
   * @param label_position - Optional position for the label (creates connecting line)
   */
  constructor(id: string, position: THREE.Vector3, label_position?: THREE.Vector3) {
    this.id = id
    this.position = position.clone()
    this.group = new THREE.Group()
    this.group.name = `anchor_marker_${id}`

    // Create sphere
    const sphere_geometry = new THREE.SphereGeometry(this.SPHERE_RADIUS, 16, 16)
    const sphere_material = new THREE.MeshBasicMaterial({
      color: this._state,
      transparent: true,
      opacity: 0.8,
      depthTest: false,
    })
    this.sphere = new THREE.Mesh(sphere_geometry, sphere_material)
    this.sphere.position.copy(position)
    this.group.add(this.sphere)

    // Create line to label if label position provided
    if (label_position) {
      this.create_line(label_position)
    }
  }

  /**
   * Create or update the line connecting anchor to label
   * @param label_position - Position of the label
   */
  public create_line(label_position: THREE.Vector3): void {
    // Remove existing line
    if (this.line) {
      this.group.remove(this.line)
      this.line.geometry.dispose()
      ;(this.line.material as THREE.Material).dispose()
    }

    // Create new line
    const points = [this.position, label_position]
    const line_geometry = new THREE.BufferGeometry().setFromPoints(points)
    const line_material = new THREE.LineBasicMaterial({
      color: this._state,
      transparent: true,
      opacity: 0.5,
      depthTest: false,
    })
    this.line = new THREE.Line(line_geometry, line_material)
    this.group.add(this.line)
  }

  /**
   * Remove the connecting line
   */
  public remove_line(): void {
    if (this.line) {
      this.group.remove(this.line)
      this.line.geometry.dispose()
      ;(this.line.material as THREE.Material).dispose()
      this.line = undefined
    }
  }

  /**
   * Set the visual state of the marker
   * @param state - New state (DEFAULT, HOVER, SELECTED)
   */
  public set_state(state: AnchorMarkerState): void {
    this._state = state
    const material = this.sphere.material as THREE.MeshBasicMaterial
    material.color.setHex(state)

    // Update line color if it exists
    if (this.line) {
      const line_material = this.line.material as THREE.LineBasicMaterial
      line_material.color.setHex(state)
    }
  }

  /**
   * Get current visual state
   */
  public get state(): AnchorMarkerState {
    return this._state
  }

  /**
   * Set marker visibility
   * @param visible - Whether marker should be visible
   */
  public set_visible(visible: boolean): void {
    this._is_visible = visible
    this.group.visible = visible
  }

  /**
   * Get marker visibility
   */
  public get visible(): boolean {
    return this._is_visible
  }

  /**
   * Get the Three.js group containing all marker visuals
   */
  public get object(): THREE.Group {
    return this.group
  }

  /**
   * Check if a raycast intersection hit this marker's sphere
   * @param intersection - Raycast intersection result
   * @returns true if intersection is this marker's sphere
   */
  public contains_intersection(intersection: THREE.Intersection): boolean {
    return intersection.object === this.sphere
  }

  /**
   * Dispose of marker resources
   */
  public dispose(): void {
    this.sphere.geometry.dispose()
    ;(this.sphere.material as THREE.Material).dispose()
    this.remove_line()
  }
}
