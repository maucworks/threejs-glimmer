import * as THREE from 'three';

/**
 * Shader definition and uniforms for the conditional line material.
 */
const uniforms = {
    linewidth: { value: 1 },
    resolution: { value: new THREE.Vector2(1, 1) },
    dashScale: { value: 1 },
    dashSize: { value: 1 },
    gapSize: { value: 1 },
    opacity: { value: 1 }
};

const shader = {
    uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.common,
        THREE.UniformsLib.fog,
        uniforms
    ]),

    vertexShader: /* glsl */`
        #include <common>
        #include <color_pars_vertex>
        #include <fog_pars_vertex>
        #include <logdepthbuf_pars_vertex>
        #include <clipping_planes_pars_vertex>

        uniform float linewidth;
        uniform vec2 resolution;

        attribute vec3 control0;
        attribute vec3 control1;
        attribute vec3 direction;

        attribute vec3 instanceStart;
        attribute vec3 instanceEnd;

        attribute vec3 instanceColorStart;
        attribute vec3 instanceColorEnd;

        varying vec2 vUv;

        #ifdef USE_DASH
            uniform float dashScale;
            attribute float instanceDistanceStart;
            attribute float instanceDistanceEnd;
            varying float vLineDistance;
        #endif

        void trimSegment(const in vec4 start, inout vec4 end) {
            float a = projectionMatrix[2][2];
            float b = projectionMatrix[3][2];
            float nearEstimate = -0.5 * b / a;
            float alpha = (nearEstimate - start.z) / (end.z - start.z);
            end.xyz = mix(start.xyz, end.xyz, alpha);
        }

        void main() {
            #ifdef USE_COLOR
                vColor.xyz = (position.y < 0.5) ? instanceColorStart : instanceColorEnd;
            #endif

            #ifdef USE_DASH
                vLineDistance = (position.y < 0.5) ? dashScale * instanceDistanceStart : dashScale * instanceDistanceEnd;
            #endif

            float aspect = resolution.x / resolution.y;
            vUv = uv;

            vec4 start = modelViewMatrix * vec4(instanceStart, 1.0);
            vec4 end = modelViewMatrix * vec4(instanceEnd, 1.0);

            bool perspective = (projectionMatrix[2][3] == -1.0);

            if (perspective) {
                if (start.z < 0.0 && end.z >= 0.0) {
                    trimSegment(start, end);
                } else if (end.z < 0.0 && start.z >= 0.0) {
                    trimSegment(end, start);
                }
            }

            vec4 clipStart = projectionMatrix * start;
            vec4 clipEnd = projectionMatrix * end;

            vec2 ndcStart = clipStart.xy / clipStart.w;
            vec2 ndcEnd = clipEnd.xy / clipEnd.w;

            vec2 dir = ndcEnd - ndcStart;
            dir.x *= aspect;
            dir = normalize(dir);

            vec2 offset = vec2(-dir.y, dir.x);
            dir.x /= aspect;
            offset.x /= aspect;

            if (position.x < 0.0) offset *= -1.0;

            if (position.y < 0.0) {
                offset += -dir;
            } else if (position.y > 1.0) {
                offset += dir;
            }

            offset *= linewidth;
            offset /= resolution.y;

            vec4 clip = (position.y < 0.5) ? clipStart : clipEnd;
            offset *= clip.w;
            clip.xy += offset;
            gl_Position = clip;

            #include <logdepthbuf_vertex>
            #include <clipping_planes_vertex>
            #include <fog_vertex>
        }
    `,

    fragmentShader: /* glsl */`
        uniform vec3 diffuse;
        uniform float opacity;

        #ifdef USE_DASH
            uniform float dashSize;
            uniform float gapSize;
        #endif

        varying float vLineDistance;

        #include <common>
        #include <color_pars_fragment>
        #include <fog_pars_fragment>
        #include <logdepthbuf_pars_fragment>
        #include <clipping_planes_pars_fragment>

        varying vec2 vUv;

        void main() {
            #include <clipping_planes_fragment>

            #ifdef USE_DASH
                if (vUv.y < -1.0 || vUv.y > 1.0) discard;
                if (mod(vLineDistance, dashSize + gapSize) > dashSize) discard;
            #endif

            if (abs(vUv.y) > 1.0) {
                float a = vUv.x;
                float b = (vUv.y > 0.0) ? vUv.y - 1.0 : vUv.y + 1.0;
                float len2 = a * a + b * b;
                if (len2 > 1.0) discard;
            }

            vec4 diffuseColor = vec4(diffuse, opacity);

            #include <logdepthbuf_fragment>
            #include <color_fragment>

            gl_FragColor = vec4(diffuseColor.rgb, diffuseColor.a);

            #include <tonemapping_fragment>
            #include <encodings_fragment>
            #include <fog_fragment>
            #include <premultiplied_alpha_fragment>
        }
    `
};

/**
 * ConditionalLineMaterial - A custom shader material for conditional lines.
 */
export class ConditionalLineMaterial extends THREE.ShaderMaterial {
    dashed: boolean;

    constructor(parameters: THREE.ShaderMaterialParameters & {
        color?: THREE.Color | string | number;
        linewidth?: number;
        dashScale?: number;
        dashSize?: number;
        gapSize?: number;
        resolution?: THREE.Vector2;
    }) {
        super({
            type: 'ConditionalLineMaterial',
            uniforms: THREE.UniformsUtils.clone(shader.uniforms),
            vertexShader: shader.vertexShader,
            fragmentShader: shader.fragmentShader,
            clipping: true // required for clipping support
        });

        this.dashed = false;

        Object.defineProperties(this, {
            color: {
                enumerable: true,
                get: () => this.uniforms.diffuse.value,
                set: (value: THREE.Color | string | number) => {
                    this.uniforms.diffuse.value = new THREE.Color(value);
                }
            },
            linewidth: {
                enumerable: true,
                get: () => this.uniforms.linewidth.value,
                set: (value: number) => {
                    this.uniforms.linewidth.value = value;
                }
            },
            dashScale: {
                enumerable: true,
                get: () => this.uniforms.dashScale.value,
                set: (value: number) => {
                    this.uniforms.dashScale.value = value;
                }
            },
            dashSize: {
                enumerable: true,
                get: () => this.uniforms.dashSize.value,
                set: (value: number) => {
                    this.uniforms.dashSize.value = value;
                }
            },
            gapSize: {
                enumerable: true,
                get: () => this.uniforms.gapSize.value,
                set: (value: number) => {
                    this.uniforms.gapSize.value = value;
                }
            },
            opacity: {
                enumerable: true,
                get: () => this.uniforms.opacity.value,
                set: (value: number) => {
                    this.uniforms.opacity.value = value;
                }
            },
            resolution: {
                enumerable: true,
                get: () => this.uniforms.resolution.value,
                set: (value: THREE.Vector2) => {
                    this.uniforms.resolution.value.copy(value);
                }
            }
        });

        this.setValues(parameters);
    }

    readonly isConditionalLineMaterial = true;
}
