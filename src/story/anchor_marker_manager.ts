import * as THREE from 'three'
import { AnchorMarker, AnchorMarkerState } from './anchor_marker'

/**
 * Anchor data structure for creating markers
 */
export interface AnchorData {
  id: string
  position: THREE.Vector3
  label_position?: THREE.Vector3
}

/**
 * AnchorMarkerManager - Manages all anchor markers in edit mode
 *
 * Handles creation, visibility, selection, hover states, and raycasting
 * for all anchor markers in the scene.
 */
export class AnchorMarkerManager {
  private markers: Map<string, AnchorMarker> = new Map()
  private scene: THREE.Scene
  private raycaster: THREE.Raycaster
  private selected_marker?: AnchorMarker
  private hovered_marker?: AnchorMarker
  private _is_visible: boolean = false

  constructor(scene: THREE.Scene) {
    this.scene = scene
    this.raycaster = new THREE.Raycaster()
    // Increase threshold for easier selection of small spheres
    this.raycaster.params.Points = { threshold: 0.2 }
  }

  /**
   * Create markers from anchor data array
   * @param anchors - Array of anchor data
   */
  public create_markers(anchors: AnchorData[]): void {
    // Remove existing markers
    this.clear_markers()

    // Create new markers
    for (const anchor of anchors) {
      const marker = new AnchorMarker(anchor.id, anchor.position, anchor.label_position)
      marker.set_visible(this._is_visible)
      this.markers.set(anchor.id, marker)
      this.scene.add(marker.object)
    }
  }

  /**
   * Add a single marker
   * @param anchor - Anchor data
   */
  public add_marker(anchor: AnchorData): void {
    // Remove existing marker with same id if present
    this.remove_marker(anchor.id)

    const marker = new AnchorMarker(anchor.id, anchor.position, anchor.label_position)
    marker.set_visible(this._is_visible)
    this.markers.set(anchor.id, marker)
    this.scene.add(marker.object)
  }

  /**
   * Remove a marker by id
   * @param id - Marker id to remove
   */
  public remove_marker(id: string): void {
    const marker = this.markers.get(id)
    if (marker) {
      this.scene.remove(marker.object)
      marker.dispose()
      this.markers.delete(id)

      // Clear selection/hover if this marker was selected/hovered
      if (this.selected_marker === marker) {
        this.selected_marker = undefined
      }
      if (this.hovered_marker === marker) {
        this.hovered_marker = undefined
      }
    }
  }

  /**
   * Get a marker by id
   * @param id - Marker id
   * @returns Marker instance or undefined
   */
  public get_marker(id: string): AnchorMarker | undefined {
    return this.markers.get(id)
  }

  /**
   * Get all markers
   * @returns Array of all markers
   */
  public get_all_markers(): AnchorMarker[] {
    return Array.from(this.markers.values())
  }

  /**
   * Clear all markers
   */
  public clear_markers(): void {
    for (const marker of this.markers.values()) {
      this.scene.remove(marker.object)
      marker.dispose()
    }
    this.markers.clear()
    this.selected_marker = undefined
    this.hovered_marker = undefined
  }

  /**
   * Show all markers (make them visible)
   */
  public show_all_markers(): void {
    this._is_visible = true
    for (const marker of this.markers.values()) {
      marker.set_visible(true)
    }
  }

  /**
   * Hide all markers
   */
  public hide_all_markers(): void {
    this._is_visible = false
    for (const marker of this.markers.values()) {
      marker.set_visible(false)
    }
  }

  /**
   * Check if markers are visible
   */
  public get visible(): boolean {
    return this._is_visible
  }

  /**
   * Raycast to find marker under mouse
   * @param camera - Camera to raycast from
   * @param mouse - Normalized mouse coordinates (-1 to 1)
   * @returns Marker hit by raycast, or undefined
   */
  public raycast_markers(camera: THREE.Camera, mouse: THREE.Vector2): AnchorMarker | undefined {
    if (!this._is_visible || this.markers.size === 0) {
      return undefined
    }

    this.raycaster.setFromCamera(mouse, camera)

    // Collect all marker objects for raycasting
    const marker_objects: THREE.Object3D[] = []
    for (const marker of this.markers.values()) {
      marker_objects.push(marker.object)
    }

    const intersections = this.raycaster.intersectObjects(marker_objects, true)

    // Find first marker that contains the intersection
    for (const intersection of intersections) {
      for (const marker of this.markers.values()) {
        if (marker.contains_intersection(intersection)) {
          return marker
        }
      }
    }

    return undefined
  }

  /**
   * Set the selected marker
   * @param marker - Marker to select (or undefined to deselect all)
   */
  public select_marker(marker?: AnchorMarker): void {
    // Deselect previous
    if (this.selected_marker && this.selected_marker !== marker) {
      this.selected_marker.set_state(AnchorMarkerState.DEFAULT)
    }

    // Select new
    this.selected_marker = marker
    if (marker) {
      marker.set_state(AnchorMarkerState.SELECTED)
    }
  }

  /**
   * Get the currently selected marker
   */
  public get_selected_marker(): AnchorMarker | undefined {
    return this.selected_marker
  }

  /**
   * Set the hovered marker
   * @param marker - Marker to hover (or undefined to clear hover)
   */
  public set_hovered_marker(marker?: AnchorMarker): void {
    // Clear previous hover (but only if not selected)
    if (this.hovered_marker && this.hovered_marker !== marker) {
      if (this.hovered_marker !== this.selected_marker) {
        this.hovered_marker.set_state(AnchorMarkerState.DEFAULT)
      }
    }

    // Set new hover (but only if not selected)
    this.hovered_marker = marker
    if (marker && marker !== this.selected_marker) {
      marker.set_state(AnchorMarkerState.HOVER)
    }
  }

  /**
   * Get the currently hovered marker
   */
  public get_hovered_marker(): AnchorMarker | undefined {
    return this.hovered_marker
  }

  /**
   * Update marker line position (e.g., when label moves)
   * @param id - Marker id
   * @param label_position - New label position
   */
  public update_marker_line(id: string, label_position: THREE.Vector3): void {
    const marker = this.markers.get(id)
    if (marker) {
      marker.create_line(label_position)
    }
  }

  /**
   * Dispose of all resources
   */
  public dispose(): void {
    this.clear_markers()
  }
}
