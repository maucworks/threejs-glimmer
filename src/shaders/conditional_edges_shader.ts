import conditional_edge_vert from "./glsl/conditional_edge.vert?raw";
import conditional_edge_frag from "./glsl/conditional_edge.frag?raw";

import * as THREE from "three";

/**
 * ConditionalEdgesShader - A custom shader definition for conditional edges.
 */
export const ConditionalEdgesShader: {
  uniforms: {
    diffuse: { value: THREE.Color };
    opacity: { value: number };
  };
  vertexShader: string;
  fragmentShader: string;
} = {
  uniforms: {
    diffuse: {
      value: new THREE.Color(),
    },
    opacity: {
      value: 1.0,
    },
  },

  vertexShader: conditional_edge_vert,

  fragmentShader: conditional_edge_frag,
};
