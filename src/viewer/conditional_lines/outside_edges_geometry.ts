import * as THREE from 'three';

/**
 * OutsideEdgesGeometry - A custom geometry class to detect and process outer edges of a geometry.
 */
export class OutsideEdgesGeometry extends THREE.BufferGeometry {

    constructor(geometry: THREE.BufferGeometry) {
        super();

        const edgeInfo: Record<string, [number, number]> = {};
        const index = geometry.index as THREE.BufferAttribute;
        const position = geometry.attributes.position as THREE.BufferAttribute;

        for (let i = 0, l = index.count; i < l; i += 3) {
            const indices = [
                index.getX(i + 0),
                index.getX(i + 1),
                index.getX(i + 2),
            ];

            for (let j = 0; j < 3; j++) {
                const index0 = indices[j];
                const index1 = indices[(j + 1) % 3];

                const hash = `${index0}_${index1}`;
                const reverseHash = `${index1}_${index0}`;

                if (reverseHash in edgeInfo) {
                    delete edgeInfo[reverseHash];
                } else {
                    edgeInfo[hash] = [index0, index1];
                }
            }
        }

        const edgePositions: number[] = [];
        const vec = new THREE.Vector3();

        for (const key in edgeInfo) {
            const [i0, i1] = edgeInfo[key];

            vec.fromBufferAttribute(position, i0);
            edgePositions.push(vec.x, vec.y, vec.z);

            vec.fromBufferAttribute(position, i1);
            edgePositions.push(vec.x, vec.y, vec.z);
        }

        this.setAttribute('position', new THREE.BufferAttribute(new Float32Array(edgePositions), 3, false));
    }
}
