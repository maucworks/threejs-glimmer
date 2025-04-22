import * as THREE from 'three';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';

export class ConditionalLineSegmentsGeometry extends LineSegmentsGeometry {

  /**
   * Populates this geometry from a ConditionalEdgesGeometry (or any BufferGeometry
   * whose attributes include `direction`, `control0`, and `control1`).
   */
  fromConditionalEdgesGeometry(
    geometry: THREE.BufferGeometry & {
      attributes: {
        direction: THREE.BufferAttribute;
        control0: THREE.BufferAttribute;
        control1: THREE.BufferAttribute;
      };
    }
  ): this {
    // build the line segments from the base edges
    super.fromEdgesGeometry(geometry);

    const { direction, control0, control1 } = geometry.attributes;

    // interleave and set the custom attributes on the line segments geometry
    this.setAttribute(
      'direction',
      new THREE.InterleavedBufferAttribute(
        new THREE.InstancedInterleavedBuffer(direction.array, /*stride=*/6, /*meshPerAttribute=*/1),
        /*itemSize=*/3,
        /*offset=*/0
      )
    );

    this.setAttribute(
      'control0',
      new THREE.InterleavedBufferAttribute(
        new THREE.InstancedInterleavedBuffer(control0.array, /*stride=*/6, /*meshPerAttribute=*/1),
        /*itemSize=*/3,
        /*offset=*/0
      )
    );

    this.setAttribute(
      'control1',
      new THREE.InterleavedBufferAttribute(
        new THREE.InstancedInterleavedBuffer(control1.array, /*stride=*/6, /*meshPerAttribute=*/1),
        /*itemSize=*/3,
        /*offset=*/0
      )
    );

    return this;
  }

}
