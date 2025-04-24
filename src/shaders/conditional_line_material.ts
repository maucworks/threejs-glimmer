import * as THREE from "three";
import conditional_line_vert from "./glsl/conditional_line.vert?raw";
import conditional_line_frag from "./glsl/conditional_line.frag?raw";

/**
 * Shader definition and uniforms for the conditional line material.
 */
const uniforms = {
  linewidth: { value: 1 },
  resolution: { value: new THREE.Vector2(1, 1) },
  dashScale: { value: 1 },
  dashSize: { value: 1 },
  gapSize: { value: 1 },
  opacity: { value: 1 },
};

const shader = {
  uniforms: THREE.UniformsUtils.merge([
    THREE.UniformsLib.common,
    THREE.UniformsLib.fog,
    uniforms,
  ]),

  vertexShader: conditional_line_vert,

  fragmentShader: conditional_line_frag,
};

/**
 * ConditionalLineMaterial - A custom shader material for conditional lines.
 */
export class ConditionalLineMaterial extends THREE.ShaderMaterial {
  dashed: boolean;

  constructor(
    parameters: THREE.ShaderMaterialParameters & {
      color?: THREE.Color | string | number;
      linewidth?: number;
      dashScale?: number;
      dashSize?: number;
      gapSize?: number;
      resolution?: THREE.Vector2;
    },
  ) {
    super({
      uniforms: THREE.UniformsUtils.clone(shader.uniforms),
      vertexShader: shader.vertexShader,
      fragmentShader: shader.fragmentShader,
      clipping: true, // required for clipping support
    });

    this.dashed = false;

    Object.defineProperties(this, {
      color: {
        enumerable: true,
        get: () => this.uniforms.diffuse.value,
        set: (value: THREE.Color | string | number) => {
          this.uniforms.diffuse.value = new THREE.Color(value);
        },
      },
      linewidth: {
        enumerable: true,
        get: () => this.uniforms.linewidth.value,
        set: (value: number) => {
          this.uniforms.linewidth.value = value;
        },
      },
      dashScale: {
        enumerable: true,
        get: () => this.uniforms.dashScale.value,
        set: (value: number) => {
          this.uniforms.dashScale.value = value;
        },
      },
      dashSize: {
        enumerable: true,
        get: () => this.uniforms.dashSize.value,
        set: (value: number) => {
          this.uniforms.dashSize.value = value;
        },
      },
      gapSize: {
        enumerable: true,
        get: () => this.uniforms.gapSize.value,
        set: (value: number) => {
          this.uniforms.gapSize.value = value;
        },
      },
      opacity: {
        enumerable: true,
        get: () => this.uniforms.opacity.value,
        set: (value: number) => {
          this.uniforms.opacity.value = value;
        },
      },
      resolution: {
        enumerable: true,
        get: () => this.uniforms.resolution.value,
        set: (value: THREE.Vector2) => {
          this.uniforms.resolution.value.copy(value);
        },
      },
    });

    this.setValues(parameters);
  }

  readonly isConditionalLineMaterial = true;
}
