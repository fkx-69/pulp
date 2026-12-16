import * as T from 'three'

// The CSS boundary is measured from the top. The framebuffer counts from the bottom.
// Keep these uniforms shared by ink, water and metal across all four models.
export function studioUniforms() {
  const palette = getComputedStyle(document.documentElement)
  const swatch = (name: string) => new T.Uniform(new T.Color(palette.getPropertyValue(name).trim()))
  return {
    uHero: swatch('--blue'),
    uPaper: swatch('--white'),
    uSplit: new T.Uniform(new T.Vector2(1, 1)),
  }
}

export type StudioUniforms = ReturnType<typeof studioUniforms>

// Analytical cyclorama softboxes identical to scripts/finish.py.
const BOXES: readonly [number, number, number, number, number][] = [
  [-164, 207, 54, 185, 3.5],
  [-285, 240, 21, 215, 6],
  [96, 170, 78, 128, 0.95],
  [240, 224, 22, 174, 4.3],
  [441, 225, 64, 189, 3],
  [0, 14, 700, 45, 0.53],
  [0, 455, 760, 21, 1.4],
]

const ENV_MAX_L = 8.0
const ENV_SPEC_MAX_LOD = 4.0
const ENV_IRR_LOD = 5.0

function studioLuminance(dx: number, dy: number, dz: number): number {
  const u = Math.atan2(dz, dx) / (2 * Math.PI) + 0.5
  const v = Math.asin(Math.max(-1, Math.min(1, dy))) / Math.PI + 0.5
  const Y = (1 - v) * 512
  const X = ((((u * 1024 - 768 + 512) % 1024) + 1024) % 1024) - 512
  const c = Math.cos((Y - 148) * 0.008)
  let L = 0.06 + 0.24 * c * c
  for (let i = 0; i < BOXES.length; i++) {
    const [x, y, w, h, power] = BOXES[i]
    const ax = (X - x) / w
    const ay = (Y - y) / h
    const ax2 = ax * ax
    const ay2 = ay * ay
    L += power * Math.exp(-(ax2 * ax2) - ay2 * ay2)
  }
  return L
}

function faceDir(face: number, s: number, t: number): [number, number, number] {
  let x = 0,
    y = 0,
    z = 0
  if (face === 0) {
    x = 1
    y = -t
    z = -s
  } else if (face === 1) {
    x = -1
    y = -t
    z = s
  } else if (face === 2) {
    x = s
    y = 1
    z = t
  } else if (face === 3) {
    x = s
    y = -1
    z = -t
  } else if (face === 4) {
    x = s
    y = -t
    z = 1
  } else {
    x = -s
    y = -t
    z = -1
  }
  const inv = 1 / Math.hypot(x, y, z)
  return [x * inv, y * inv, z * inv]
}

function radicalInverse(bits: number): number {
  bits = ((bits << 16) | (bits >>> 16)) >>> 0
  bits = (((bits & 0x55555555) << 1) | ((bits & 0xaaaaaaaa) >>> 1)) >>> 0
  bits = (((bits & 0x33333333) << 2) | ((bits & 0xcccccccc) >>> 2)) >>> 0
  bits = (((bits & 0x0f0f0f0f) << 4) | ((bits & 0xf0f0f0f0) >>> 4)) >>> 0
  bits = (((bits & 0x00ff00ff) << 8) | ((bits & 0xff00ff00) >>> 8)) >>> 0
  return bits * 2.3283064365386963e-10
}

// Synthesizes a 64x64 RGBA8 GGX-prefiltered CubeTexture with custom mipmaps:
// levels 0..4 store specular radiance for roughness in [0..1];
// levels 5..6 store cosine-weighted hemisphere diffuse irradiance.
// 0 KB network cost, ~3 ms startup, and 8-bit native hardware/SIMD textureLod filtering.
export function createStudioEnv(): T.CubeTexture {
  const LW = 128,
    LH = 64
  const lut = new Float32Array(LW * LH)
  for (let y = 0; y < LH; y++) {
    const phi = (0.5 - (y + 0.5) / LH) * Math.PI
    const cp = Math.cos(phi),
      sp = Math.sin(phi)
    for (let x = 0; x < LW; x++) {
      const theta = ((x + 0.5) / LW - 0.5) * 2 * Math.PI
      lut[y * LW + x] = studioLuminance(Math.cos(theta) * cp, sp, Math.sin(theta) * cp)
    }
  }
  const sampleLut = (dx: number, dy: number, dz: number) => {
    const u = Math.atan2(dz, dx) / (2 * Math.PI) + 0.5
    const v = 0.5 - Math.asin(Math.max(-1, Math.min(1, dy))) / Math.PI
    const fx = (((u * LW - 0.5) % LW) + LW) % LW
    const fy = Math.max(0, Math.min(LH - 1.001, v * LH - 0.5))
    const x0 = fx | 0,
      x1 = (x0 + 1) % LW
    const y0 = fy | 0,
      y1 = Math.min(LH - 1, y0 + 1)
    const tx = fx - x0,
      ty = fy - y0
    const r0 = lut[y0 * LW + x0] * (1 - tx) + lut[y0 * LW + x1] * tx
    const r1 = lut[y1 * LW + x0] * (1 - tx) + lut[y1 * LW + x1] * tx
    return r0 * (1 - ty) + r1 * ty
  }

  const buildLevel = (size: number, level: number): T.DataTexture[] => {
    const faces: T.DataTexture[] = []
    const isDiffuse = level >= 5
    const roughness = isDiffuse ? 1 : 1 - Math.sqrt(Math.max(0, 1 - level / ENV_SPEC_MAX_LOD))
    const a2 = Math.max(0.0004, roughness * roughness * roughness * roughness)
    const samples = level === 0 ? 1 : isDiffuse ? 64 : 48

    for (let face = 0; face < 6; face++) {
      const data = new Uint8Array(size * size * 4)
      for (let py = 0; py < size; py++) {
        const t = (2 * (py + 0.5)) / size - 1
        for (let px = 0; px < size; px++) {
          const s = (2 * (px + 0.5)) / size - 1
          const [nx, ny, nz] = faceDir(face, s, t)
          let L = 0
          if (level === 0) {
            L = studioLuminance(nx, ny, nz)
          } else {
            // Orthonormal basis around normal N
            const ux = Math.abs(ny) < 0.99 ? 0 : 1
            const uy = Math.abs(ny) < 0.99 ? 1 : 0
            let tx = uy * nz - 0 * ny
            let ty = 0 * nx - ux * nz
            let tz = ux * ny - uy * nx
            const tinv = 1 / Math.hypot(tx, ty, tz)
            tx *= tinv
            ty *= tinv
            tz *= tinv
            const bx = ny * tz - nz * ty
            const by = nz * tx - nx * tz
            const bz = nx * ty - ny * tx

            let sum = 0,
              wSum = 0
            for (let k = 0; k < samples; k++) {
              const xi1 = (k + 0.5) / samples
              const xi2 = radicalInverse(k)
              const phi = 2 * Math.PI * xi2
              const cp = Math.cos(phi),
                sp = Math.sin(phi)
              if (isDiffuse) {
                const ct = Math.sqrt(1 - xi1)
                const st = Math.sqrt(xi1)
                const lx = (tx * cp + bx * sp) * st + nx * ct
                const ly = (ty * cp + by * sp) * st + ny * ct
                const lz = (tz * cp + bz * sp) * st + nz * ct
                sum += sampleLut(lx, ly, lz)
                wSum += 1
              } else {
                const ct = Math.sqrt((1 - xi1) / (1 + (a2 - 1) * xi1))
                const st = Math.sqrt(Math.max(0, 1 - ct * ct))
                const hx = (tx * cp + bx * sp) * st + nx * ct
                const hy = (ty * cp + by * sp) * st + ny * ct
                const hz = (tz * cp + bz * sp) * st + nz * ct
                const ndh = nx * hx + ny * hy + nz * hz
                const lx = 2 * ndh * hx - nx
                const ly = 2 * ndh * hy - ny
                const lz = 2 * ndh * hz - nz
                const ndl = nx * lx + ny * ly + nz * lz
                if (ndl > 0) {
                  sum += sampleLut(lx, ly, lz) * ndl
                  wSum += ndl
                }
              }
            }
            L = wSum > 0 ? sum / wSum : studioLuminance(nx, ny, nz)
          }
          const enc = Math.round(Math.min(1, Math.sqrt(Math.max(0, L) / ENV_MAX_L)) * 255)
          const idx = (py * size + px) * 4
          data[idx] = enc
          data[idx + 1] = enc
          data[idx + 2] = enc
          data[idx + 3] = 255
        }
      }
      const tex = new T.DataTexture(data, size, size, T.RGBAFormat, T.UnsignedByteType)
      tex.flipY = false
      faces.push(tex)
    }
    return faces
  }

  const cube = new T.CubeTexture(buildLevel(64, 0))
  cube.format = T.RGBAFormat
  cube.type = T.UnsignedByteType
  cube.generateMipmaps = false
  cube.flipY = false
  cube.minFilter = T.LinearMipmapLinearFilter
  cube.magFilter = T.LinearFilter
  cube.mipmaps = [32, 16, 8, 4, 2, 1].map((sz, i) => new T.CubeTexture(buildLevel(sz, i + 1)))
  cube.needsUpdate = true
  return cube
}

export function disposeStudioEnv(env: T.CubeTexture) {
  for (const mip of env.mipmaps as T.CubeTexture[]) {
    for (const face of mip.images as T.DataTexture[]) face.dispose()
    mip.dispose()
  }
  for (const face of env.images as T.DataTexture[]) face.dispose()
  env.dispose()
}

const PBR_SHARED = `
uniform samplerCube uEnv;
uniform vec3 uHero, uPaper;
uniform vec2 uSplit;

vec2 dfgApprox(float dotNV, float roughness) {
  const vec4 c0 = vec4(-1.0, -0.0275, -0.572, 0.022);
  const vec4 c1 = vec4(1.0, 0.0425, 1.04, -0.04);
  vec4 r = roughness * c0 + c1;
  float a004 = min(r.x * r.x, exp2(-9.28 * dotNV)) * r.x + r.y;
  return vec2(-1.04, 1.04) * a004 + r.zw;
}

vec3 neutralToneMapping(vec3 color) {
  const float StartCompression = 0.76;
  const float Desaturation = 0.15;
  color *= 1.15;
  float x = min(color.r, min(color.g, color.b));
  float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  color -= offset;
  float peak = max(color.r, max(color.g, color.b));
  if (peak < StartCompression) return color;
  float d = 1.0 - StartCompression;
  float newPeak = 1.0 - d * d / (peak + d - StartCompression);
  color *= newPeak / peak;
  float g = 1.0 - 1.0 / (Desaturation * (peak - newPeak) + 1.0);
  return mix(color, vec3(newPeak), g);
}

vec3 linearToSrgb(vec3 c) {
  vec3 s1 = sqrt(c);
  vec3 s2 = sqrt(s1);
  vec3 s3 = sqrt(s2);
  return max(vec3(0.0), 0.662002687 * s1 + 0.684122060 * s2 - 0.323583601 * s3 - 0.0225411470 * c);
}

vec3 shadeStudio(vec3 baseColor, float metalness, float roughness, vec3 N, vec3 V) {
  float dotNV = clamp(dot(N, V), 0.0, 1.0);
  vec3 diffuseColor = baseColor * (1.0 - metalness);
  vec3 specularColor = mix(vec3(0.04), baseColor, metalness);

  vec2 fab = dfgApprox(dotNV, roughness);
  vec3 FssEss = specularColor * fab.x + fab.y;
  float Ess = fab.x + fab.y;
  float Ems = 1.0 - Ess;
  vec3 Favg = specularColor + (1.0 - specularColor) * 0.047619;
  vec3 FmsEms = (FssEss * Favg / (1.0 - Ems * Favg)) * Ems;

  mat3 viewRot = mat3(viewMatrix);
  vec3 reflected = reflect(-V, N);
  vec3 worldN = N * viewRot;
  vec3 worldR = reflected * viewRot;
  float r2 = roughness * roughness;
  vec3 bentR = mix(worldR, worldN, r2 * r2);
  float specLod = clamp(roughness * (2.0 - roughness) * ${ENV_SPEC_MAX_LOD.toFixed(1)}, 0.0, ${ENV_SPEC_MAX_LOD.toFixed(1)});
  float radS = textureLod(uEnv, bentR, specLod).r;
  float irrS = textureLod(uEnv, worldN, ${ENV_IRR_LOD.toFixed(1)}).r;
  float radiance = radS * radS * ${(ENV_MAX_L * 0.85).toFixed(2)};
  float irradiance = irrS * irrS * ${(ENV_MAX_L * 0.85).toFixed(2)};

  vec3 totalSpecular = radiance * FssEss + irradiance * FmsEms;
  vec3 totalDiffuse = diffuseColor * (1.0 - FssEss - FmsEms) * irradiance;
  vec3 outgoingLight = totalDiffuse + totalSpecular;

  // Screen-space backdrop reflection (hero blue / paper cream) matching studio composition.
  float y = 1.0 - gl_FragCoord.y * uSplit.x;
  float softness = min(0.145, min(uSplit.y, 1.0 - uSplit.y)) + 0.00001;
  float blue = smoothstep(-softness, softness, uSplit.y - y + 0.32 * softness * reflected.y);
  float wall = smoothstep(-0.12, 0.85, -reflected.z);
  float edge = 1.0 - dotNV;
  float edge2 = edge * edge;
  float fresnel = 0.045 + 0.955 * edge2 * edge2 * edge;
  float metal = smoothstep(0.35, 0.85, metalness);
  float bounce = wall * mix(0.62 * fresnel, 0.52, metal);
  vec3 fill = mix(0.31 * uPaper, 1.55 * uHero, blue);
  outgoingLight += fill * (bounce + 0.055 * metal);
  outgoingLight -= blue * (vec3(1.0) - uHero) * totalSpecular * (0.66 * wall + 0.09 * metal);

  return linearToSrgb(neutralToneMapping(max(outgoingLight, vec3(0.0))));
}
`

export function createMetalMaterial(
  source: T.MeshStandardMaterial,
  env: T.CubeTexture,
  uniforms: StudioUniforms,
): T.ShaderMaterial {
  return new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    uniforms: {
      ...uniforms,
      uEnv: { value: env },
      uColor: { value: source.color.clone() },
      uMetalness: { value: source.metalness },
      uRoughness: { value: source.roughness },
    },
    vertexShader: `
      out vec3 vNormal;
      out vec3 vViewPos;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormal = normalMatrix * normal;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      precision highp float;
      in vec3 vNormal;
      in vec3 vViewPos;
      uniform vec3 uColor;
      uniform float uMetalness;
      uniform float uRoughness;
      out vec4 fragColor;
      ${PBR_SHARED}
      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewPos);
        // Geometric specular AA (Kaplanyan & Hill): filter sub-pixel normal curvature on the
        // tightly rolled metallic rim by widening roughness locally into smoother cubemap mips.
        vec3 dndu = dFdx(N);
        vec3 dndv = dFdy(N);
        float variance = 0.35 * (dot(dndu, dndu) + dot(dndv, dndv));
        float kernelRoughness = min(2.0 * variance, 0.24);
        float roughness = sqrt(clamp(uRoughness * uRoughness + kernelRoughness, 0.0, 1.0));
        fragColor = vec4(shadeStudio(uColor, uMetalness, roughness, N, V), 1.0);
      }
    `,
  })
}

export function createLabelMaterial(
  map: T.Texture,
  drops: T.Texture,
  env: T.CubeTexture,
  uniforms: StudioUniforms,
): T.ShaderMaterial {
  return new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    uniforms: {
      ...uniforms,
      uEnv: { value: env },
      uMap: { value: map },
      uDrops: { value: drops },
      uRoughScale: { value: 1.0 },
    },
    vertexShader: `
      out vec2 vUv;
      out vec3 vNormal;
      out vec3 vTangent;
      out vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;

        // Analytical cylindrical tangent frame on the lathed can body (zero vertex tangent buffer,
        // zero dFdx/dFdy screen-space block derivatives in fragment shader).
        vec3 localN = normalize(normal);
        vec3 localT = normalize(vec3(position.z, 0.0, -position.x));
        localT = normalize(localT - localN * dot(localN, localT));

        vNormal = normalMatrix * localN;
        vTangent = normalMatrix * localT;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      precision highp float;
      in vec2 vUv;
      in vec3 vNormal;
      in vec3 vTangent;
      in vec3 vViewPos;
      uniform sampler2D uMap;
      uniform sampler2D uDrops;
      uniform float uRoughScale;
      out vec4 fragColor;
      ${PBR_SHARED}
      void main() {
        vec3 baseColor = texture(uMap, vUv).rgb;
        vec3 d = texture(uDrops, vUv).rgb;
        float lens = smoothstep(0.08, 0.42, d.b);
        vec3 N = normalize(vNormal);

        if (lens > 0.004) {
          vec2 nxy = (d.rg * 2.0 - 1.0) * lens;
          float nz = sqrt(max(0.04, 1.0 - dot(nxy, nxy)));

          // Reconstruct condensation refraction & highlight directly from the shared droplet map.
          float inv = 1.0 / (0.62 * nz);
          float uGrad = -nxy.x * inv;
          float vGrad = nxy.y * inv;
          float shade = clamp(-0.24 - vGrad * 0.40, -0.53, 0.34) * lens;
          float du = uGrad - 0.52;
          float dv = vGrad - 0.63;
          float glint = exp(-(du * du + dv * dv) * 9.0) * lens;

          vec3 c = clamp(sqrt(max(baseColor, vec3(0.0))) * (1.0 + shade) + glint * 1.184, 0.0, 1.0);
          baseColor = c * c;

          vec3 T = normalize(vTangent);
          vec3 B = cross(N, T);
          N = normalize(T * nxy.x + B * nxy.y + N * nz);
        }

        float roughness = mix(0.4118, 0.1294, lens) * uRoughScale;
        float metalness = mix(0.2157, 0.0588, lens);
        fragColor = vec4(shadeStudio(baseColor, metalness, roughness, N, normalize(vViewPos)), 1.0);
      }
    `,
  })
}

// Sample just the two rims and shoulders of the lathed model in model.py.
// No mesh readback, raycasting, shadow maps or layout reads in the frame loop.
const outline: T.Vector3[] = []
for (const [y, radius] of [
  [-2.16, 0.765],
  [-1.94, 0.99],
  [1.76, 0.99],
  [2.15, 0.92],
]) {
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8
    outline.push(new T.Vector3(radius * Math.cos(a), y, radius * Math.sin(a)))
  }
}

const clip = new T.Matrix4()
const point = new T.Vector3()
const top = new T.Vector3()
const foot = new T.Vector3()

// Called after the render, when both the object and camera matrices are current.
export function projectShadow(
  element: HTMLDivElement,
  model: T.Object3D,
  camera: T.Camera,
  slide: number,
  boundary: number,
) {
  if (!model.visible) {
    if (element.style.opacity !== '0') element.style.opacity = '0'
    return
  }
  clip
    .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    .multiply(model.matrixWorld)
  let left = Infinity,
    right = -Infinity,
    bottom = Infinity
  for (const vertex of outline) {
    point.copy(vertex).applyMatrix4(clip)
    left = Math.min(left, point.x)
    right = Math.max(right, point.x)
    bottom = Math.min(bottom, point.y)
  }
  top.set(0, 2.16, 0).applyMatrix4(clip)
  foot.set(0, -2.16, 0).applyMatrix4(clip)
  // Bias towards the end nearest the ground, continuously even when inverted.
  const tilt = T.MathUtils.clamp((top.y - foot.y) * 0.8, -1, 1)
  const x = T.MathUtils.lerp(top.x, foot.x, 0.5 + 0.18 * tilt)
  const lift = T.MathUtils.clamp((bottom + 0.76) * 1.6, 0, 1)
  const y = -bottom + 0.057 + 0.125 * lift
  const width = (right - left) * 0.76
  const depth = 0.091 + 0.08 * lift
  const fade = 1 - T.MathUtils.smoothstep(y, 0.85, 1.01)
  // Light from the paper bounces back into the shadow. The floor follows
  // the same boundary as the reflections, independently of the can centre.
  const paper = T.MathUtils.smoothstep(0.5 + 0.5 * y - boundary, -0.12, 0.12)
  const opacity = 0.9 * fade * (1 - 0.54 * paper) * (1 - 0.55 * lift) * (1 - Math.abs(slide))
  // Transform a cached gradient. Its layer occupies 1/5 of the stage height.
  const layerHeight = 0.2
  element.style.transform = `translate3d(${(x * 50).toFixed(3)}%,${((y * 50) / layerHeight).toFixed(3)}%,0) scale(${width.toFixed(4)},${(depth / layerHeight).toFixed(4)})`
  element.style.opacity = opacity.toFixed(3)
}
