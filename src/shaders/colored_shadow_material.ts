import * as THREE from "three";
import colored_shadow_vert from "./glsl/colored_shadow.vert?raw";
import colored_shadow_frag from "./glsl/colored_shadow.frag?raw";

/**
 * ColoredShadowMaterial - A custom shader material with shadow blending.
 */
export class ColoredShadowMaterial extends THREE.ShaderMaterial {
  constructor(options?: THREE.ShaderMaterialParameters) {
    super({
      uniforms: THREE.UniformsUtils.merge([
        THREE.ShaderLib.phong.uniforms,
        {
          shadowColor: { value: new THREE.Color(0xff0000) },
        },
      ]),
      vertexShader: colored_shadow_vert,
      fragmentShader: colored_shadow_frag,
    });

    Object.defineProperties(this, {
      color: {
        get: () => this.uniforms.diffuse.value,
        set: (v: THREE.Color) => {
          this.uniforms.diffuse.value = v;
        },
      },
      shadowColor: {
        get: () => this.uniforms.shadowColor.value,
        set: (v: THREE.Color) => {
          this.uniforms.shadowColor.value = v;
        },
      },
      shininess: {
        get: () => this.uniforms.shininess.value,
        set: (v: number) => {
          this.uniforms.shininess.value = v;
        },
      },
      opacity: {
        get: () => this.uniforms.opacity.value,
        set: (v: number) => {
          this.uniforms.opacity.value = v;
        },
      },
    });

    this.setValues(options || {});
    this.lights = true;
  }
}
