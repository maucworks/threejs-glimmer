import * as THREE from 'three'
import { Brush, Evaluator, INTERSECTION } from 'three-bvh-csg'
import type { SectionBoxBounds } from './section_box'

/**
 * CSGSectionOperator - Pure CSG operations for section box
 *
 * Stateless utility that performs INTERSECTION operations on meshes.
 * Can be used independently of the interactive gizmo.
 *
 * Usage:
 * ```typescript
 * const operator = new CSGSectionOperator()
 * const bounds = { min: {x: -10, y: 0, z: -10}, max: {x: 10, y: 5, z: 10} }
 * const result = operator.apply(model, bounds)
 * scene.add(result)
 * ```
 */
export class CSGSectionOperator {
  private evaluator: Evaluator

  constructor() {
    this.evaluator = new Evaluator()
    this.evaluator.useGroups = true
  }

  /**
   * Create a box brush from bounds for CSG operations
   */
  private create_box_brush(bounds: THREE.Box3): Brush {
    const size = new THREE.Vector3()
    bounds.getSize(size)

    const center = new THREE.Vector3()
    bounds.getCenter(center)

    const geometry = new THREE.BoxGeometry(size.x, size.y, size.z)

    // Translate geometry to center position
    geometry.translate(center.x, center.y, center.z)

    const brush = new Brush(geometry)
    brush.updateMatrixWorld()

    return brush
  }

  /**
   * Apply section box to model using CSG INTERSECTION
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
   * @param bounds - Section box bounds (serializable format or Box3)
   * @returns A THREE.Group containing the sectioned mesh results (may be empty if no intersection)
   */
  public apply(model: THREE.Group | THREE.Mesh, bounds: SectionBoxBounds | THREE.Box3): THREE.Group {
    const result_group = new THREE.Group()

    // Convert bounds to Box3 if needed
    const box3 =
      bounds instanceof THREE.Box3
        ? bounds
        : new THREE.Box3(
            new THREE.Vector3(bounds.min.x, bounds.min.y, bounds.min.z),
            new THREE.Vector3(bounds.max.x, bounds.max.y, bounds.max.z)
          )

    const box_brush = this.create_box_brush(box3)

    // Collect all meshes from model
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

    // Process each mesh individually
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

    return result_group
  }

  /**
   * Dispose evaluator resources
   */
  public dispose(): void {
    // Evaluator doesn't have explicit dispose, but we can clear references
  }
}
