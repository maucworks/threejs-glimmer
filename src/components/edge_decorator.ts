import * as THREE from "three";
import * as BufferGeometryUtils from "three/examples/jsm/utils/BufferGeometryUtils";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial";
import { ConditionalEdgesGeometry } from "./conditional_lines/conditional_edges_geometry";
import { ConditionalLineSegmentsGeometry } from "./conditional_lines/conditional_line_segments_geometry";
import { ConditionalEdgesShader } from "../shaders/conditional_edges_shader";
import { ConditionalLineMaterial } from "../shaders/conditional_line_material";

/**
 * EdgeDecorator
 *
 * Utility class for generating enhanced edge renderings for THREE.Mesh objects.
 * Supports both threshold-based "classic" edges and custom shader-based "conditional" edges.
 */
export class EdgeDecorator {
  /**
   * Create thick threshold‑based edges for a mesh.
   *
   * @param mesh - The mesh whose edges to extract.
   * @param thresholdAngle - Angle in degrees; edges between faces with normals >= this angle are shown.
   * @param color - Edge line color.
   * @param linewidth - Edge line width.
   * @returns LineSegments2 object representing the thick edges.
   *
   * Note: This uses Three.js's EdgesGeometry and fat line support (LineSegments2/LineMaterial).
   */
  static thresholdEdges(
    mesh: THREE.Mesh,
    thresholdAngle: number,
    color: THREE.Color | string | number,
    linewidth = 1,
  ): LineSegments2 {
    // Extract raw edges from geometry
    const edges = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
    const lsGeom = new LineSegmentsGeometry().fromEdgesGeometry(edges);
    const mat = new LineMaterial({
      color: color,
      linewidth,
    });
    const lines = new LineSegments2(lsGeom, mat);
    lines.position.copy(mesh.position);
    lines.rotation.copy(mesh.rotation);
    lines.scale.copy(mesh.scale);
    return lines;
  }

  /**
   * Create conditional-shader edges for a mesh.
   *
   * This produces a group containing both thin (shader) and thick (fat line) edge renderings,
   * using custom conditional edge logic.
   *
   * @param mesh - The mesh whose conditional edges to compute.
   * @param color - Edge color.
   * @param linewidth - Edge line width for the thick line (default: 1).
   * @returns THREE.Group containing both thin (LineSegments) and thick (LineSegments2) edge objects.
   *
   * Note: Due to Three.js's typing limitations, type assertions are used when passing custom geometry/materials.
   */
  static conditionalEdges(
    mesh: THREE.Mesh,
    color: THREE.Color | string | number,
    linewidth = 1,
    tresholdAngle = 2,
  ): THREE.Object3D {
    // Clone and prepare geometry, remove unwanted attributes, merge vertices for stability
    const geo = mesh.geometry.clone().toNonIndexed();
    const group = new THREE.Group();
    ["normal", "uv", "uv2"].forEach((attr) => geo.deleteAttribute(attr));
    // const merged = BufferGeometryUtils.mergeVertices(geo, 10)!;
    // const merged = BufferGeometryUtils.mergeVertices(geo, 1e-4);
    const merged = BufferGeometryUtils.mergeVertices(geo, 1e-4);
    // const merged = BufferGeometryUtils.mergeVertices(geo);

    // Thin line: uses custom conditional edge geometry and shader material
    const condGeo = new ConditionalEdgesGeometry(merged, tresholdAngle);
    const condMat = new THREE.ShaderMaterial(ConditionalEdgesShader);
    condMat.uniforms.diffuse.value.set(color as any);
    const thin = new THREE.LineSegments(condGeo, condMat);
    thin.position.copy(mesh.position);
    thin.scale.copy(mesh.scale);
    thin.rotation.copy(mesh.rotation);
    group.add(thin);

    // Thick line: uses custom geometry and material for fat line support
    // Type assertions are necessary due to custom class signatures
    const thickGeom =
      new ConditionalLineSegmentsGeometry().from_conditional_edges_geometry(
        condGeo as any, // <-- Accepts custom attributes, OK for Three.js usage
      ) as LineSegmentsGeometry;
    const thickMat = new ConditionalLineMaterial({
      color,
      linewidth,
    });
    // LineSegments2 expects a LineMaterial, so we cast our custom material accordingly.
    const thick = new LineSegments2(
      thickGeom,
      thickMat as unknown as LineMaterial,
    );

    thick.position.copy(mesh.position);
    thick.scale.copy(mesh.scale);
    thick.rotation.copy(mesh.rotation);
    group.add(thick);
    return group;
  }
}
