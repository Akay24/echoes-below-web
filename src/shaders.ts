import * as THREE from 'three';

/**
 * Custom GLSL volumetric light shaft shader with Fresnel edge fade,
 * vertical attenuation, and animated underwater caustic shimmer.
 */
export function createVolumetricShaftMaterial(color = 0x38bdf8, opacity = 0.11): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalWS;
      varying vec3 vViewDirWS;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalWS = normalize(mat3(modelMatrix) * normal);
        vViewDirWS = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalWS;
      varying vec3 vViewDirWS;
      void main() {
        float fresnel = pow(abs(dot(normalize(vNormalWS), normalize(vViewDirWS))), 2.1);
        float verticalFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.18, vUv.y);
        float shimmer = 0.72 + 0.28 * sin(vUv.y * 14.0 - uTime * 0.9 + vUv.x * 6.2831);
        float bands = 0.78 + 0.22 * cos(vUv.x * 18.84 + uTime * 0.35);
        float alpha = uOpacity * fresnel * verticalFade * shimmer * bands;
        gl_FragColor = vec4(uColor * (0.9 + 0.4 * shimmer), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * Custom GLSL overhead ocean surface shader seen from underwater (Snell's window + animated waves + caustics).
 */
export function createWaterCanopyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color(0x031724) },
      uSunColor: { value: new THREE.Color(0x52d8ff) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.y += sin(p.x * 0.18 + uTime * 1.1) * 0.55 + cos(p.z * 0.22 - uTime * 0.85) * 0.45;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uDeepColor;
      uniform vec3 uSunColor;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      float wave(vec2 p, float t) {
        float w = sin(p.x * 1.3 + t * 0.9) * cos(p.y * 1.1 - t * 0.7);
        w += sin((p.x + p.y) * 2.1 - t * 1.2) * 0.5;
        w += cos((p.x - p.y) * 3.4 + t * 1.5) * 0.25;
        return w;
      }

      void main() {
        vec2 p = vWorldPos.xz * 0.16;
        float w = wave(p, uTime) * 0.5 + 0.5;
        float caustic = pow(clamp(w, 0.0, 1.0), 3.0);
        float dist = length(vWorldPos.xz - vec2(0.0, 14.0));
        float snell = exp(-dist * dist * 0.0014);
        vec3 col = mix(uDeepColor, uSunColor, snell * 0.65 + caustic * 0.42);
        float alpha = 0.58 + caustic * 0.25;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Custom Color Grading + Underwater Chromatic Vignette post-processing shader pass.
 * Delivers deep abyss teal shadows, crisp cyan midtones, warm amber highlights,
 * and subtle lens falloff.
 */
export const UnderwaterColorGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uDanger: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uDanger;
    varying vec2 vUv;
    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);
      // Subtle underwater lens chromatic fringe near screen edges
      float shift = dist * 0.0022;
      float r = texture2D(tDiffuse, vUv + centered * shift).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - centered * shift).b;
      vec3 col = vec3(r, g, b);

      // Split-tone color grade: cool abyssal shadows, gentle crisp highlights
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 shadowTint = vec3(0.92, 1.02, 1.09);
      vec3 highTint = vec3(1.03, 1.01, 0.96);
      col *= mix(shadowTint, highTint, smoothstep(0.18, 0.85, luma));

      // Gentle contrast S-curve
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.18);

      // Edge vignette + low-oxygen danger pulse
      float vig = smoothstep(0.95, 0.32, dist);
      col *= mix(0.66, 1.0, vig);
      col = mix(col, vec3(0.75, 0.08, 0.08), uDanger * (1.0 - vig) * (0.45 + 0.25 * sin(uTime * 5.0)));

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};
