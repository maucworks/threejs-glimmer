import * as THREE from "three";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";

/**
 * ConditionalLineSegmentsGeometry
 *
 * Extends LineSegmentsGeometry to support additional attributes for conditional lines.
 * Use fromConditionalEdgesGeometry to populate this geometry from a compatible BufferGeometry.
 */
export class ConditionalLineSegmentsGeometry extends LineSegmentsGeometry {
  /**
   * Populates this geometry from a ConditionalEdgesGeometry (or any BufferGeometry
   * whose attributes include `direction`, `control0`, and `control1`).
   *
   * @param geometry BufferGeometry with custom attributes.
   * @returns this
   */
  from_conditional_edges_geometry(
    geometry: THREE.BufferGeometry & {
      attributes: {
        direction: THREE.BufferAttribute;
        control0: THREE.BufferAttribute;
        control1: THREE.BufferAttribute;
      };
    },
  ): this {
    // Due to type incompatibility with fromEdgesGeometry (expects EdgesGeometry),
    // but we know our geometry is compatible, use 'as any' to bypass strict typing.
    super.fromEdgesGeometry(geometry as any);

    const { direction, control0, control1 } = geometry.attributes;

    // Interleave and set the custom attributes on the line segments geometry
    this.setAttribute(
      "direction",
      new THREE.InterleavedBufferAttribute(
        new THREE.InstancedInterleavedBuffer(
          direction.array,
          /*stride=*/ 6,
          /*meshPerAttribute=*/ 1,
        ),
        /*itemSize=*/ 3,
        /*offset=*/ 0,
      ),
    );

    this.setAttribute(
      "control0",
      new THREE.InterleavedBufferAttribute(
        new THREE.InstancedInterleavedBuffer(
          control0.array,
          /*stride=*/ 6,
          /*meshPerAttribute=*/ 1,
        ),
        /*itemSize=*/ 3,
        /*offset=*/ 0,
      ),
    );

    this.setAttribute(
      "control1",
      new THREE.InterleavedBufferAttribute(
        new THREE.InstancedInterleavedBuffer(
          control1.array,
          /*stride=*/ 6,
          /*meshPerAttribute=*/ 1,
        ),
        /*itemSize=*/ 3,
        /*offset=*/ 0,
      ),
    );

    return this;
  }
}
