'use client'
import { useRef, useEffect, useState, Suspense, useLayoutEffect, useMemo, memo } from 'react'
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import * as T from 'three'
import products from './products.json'
import type { Controller } from './controls'
import {
  createLabelMaterial,
  createMetalMaterial,
  createStudioEnv,
  disposeStudioEnv,
  projectShadow,
  studioUniforms,
} from './studio'

type Props = { index: number; control: Controller; ready: (v: boolean) => void }
type ShadowRefs = React.RefObject<(HTMLDivElement | null)[]>
type VisibleRef = React.RefObject<boolean>

const TEXTURE_URLS = ['/models/drops.webp', ...products.map((d) => '/models/' + d.id + '.webp')]
const configureGltf = (loader: GLTFLoader) => {
  loader.setMeshoptDecoder(MeshoptDecoder)
}

const Model = memo(function Model({
  index,
  control,
  ready,
  shadows,
  visible,
  software,
}: Props & { shadows: ShadowRefs; visible: VisibleRef; software: boolean }) {
  const [uniforms] = useState(studioUniforms)
  const gltf = useLoader(GLTFLoader, '/models/canette.glb', configureGltf)
  const textures = useLoader(T.TextureLoader, TEXTURE_URLS)
  const renderer = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)
  const world = useThree((s) => s.scene)

  const motion = useRef(
    products.map((_, i) => ({ x: i === index ? 0 : 1, goal: i === index ? 0 : 1 })),
  )
  const active = useRef(index)

  const rig = useMemo(() => {
    const [drops, ...albedos] = textures
    const env = createStudioEnv()
    const metalMats = new Map<T.Material, T.ShaderMaterial>()
    const meshes: {
      geometry: T.BufferGeometry
      material: T.MeshStandardMaterial
      isLabel: boolean
      matrix: T.Matrix4
    }[] = []

    gltf.scene.updateWorldMatrix(true, true)
    gltf.scene.traverse((obj) => {
      if (!(obj instanceof T.Mesh) || !(obj.material instanceof T.MeshStandardMaterial)) return
      const isLabel = obj.material.name === 'Encre' || obj.name === 'Corps_embouti'
      if (!isLabel && !metalMats.has(obj.material)) {
        metalMats.set(obj.material, createMetalMaterial(obj.material, env, uniforms))
      }
      meshes.push({
        geometry: obj.geometry,
        material: obj.material,
        isLabel,
        matrix: obj.matrixWorld.clone(),
      })
    })

    const labelMats: T.ShaderMaterial[] = []
    const cans = products.map((_, i) => {
      const group = new T.Group()
      const labelMat = createLabelMaterial(albedos[i], drops, env, uniforms)
      labelMats.push(labelMat)
      for (const part of meshes) {
        const mesh = new T.Mesh(
          part.geometry,
          part.isLabel ? labelMat : metalMats.get(part.material)!,
        )
        mesh.applyMatrix4(part.matrix)
        mesh.frustumCulled = false
        group.add(mesh)
      }
      return group
    })

    return {
      env,
      cans,
      labelMats,
      disposables: [...metalMats.values(), ...labelMats] as T.Material[],
    }
  }, [gltf, textures, uniforms])

  useLayoutEffect(() => {
    const [drops, ...albedos] = textures
    drops.flipY = false
    drops.colorSpace = T.NoColorSpace
    drops.wrapS = T.RepeatWrapping
    drops.wrapT = T.ClampToEdgeWrapping
    drops.needsUpdate = true

    const aniso = software ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy())
    for (const tex of albedos) {
      tex.flipY = false
      tex.colorSpace = T.SRGBColorSpace
      tex.wrapS = T.RepeatWrapping
      tex.wrapT = T.ClampToEdgeWrapping
      tex.anisotropy = aniso
      tex.needsUpdate = true
    }

    // Pre-upload all textures and pre-compile the two lightweight shaders once so
    // switching flavors never stalls on first visibility.
    renderer.initTexture(drops)
    for (const tex of albedos) renderer.initTexture(tex)
    renderer.compile(world, camera)

    const frame = requestAnimationFrame(() => ready(true))
    return () => cancelAnimationFrame(frame)
  }, [textures, renderer, world, camera, ready, software])

  useEffect(() => {
    return () => {
      disposeStudioEnv(rig.env)
      rig.disposables.forEach((m) => m.dispose())
    }
  }, [rig])

  useLayoutEffect(() => {
    if (active.current === index) return
    const next = motion.current[index],
      old = motion.current[active.current]
    if (Math.abs(next.x) > 0.97) next.x = control.direction
    old.goal = -control.direction
    next.goal = 0
    active.current = index
  }, [index, control])

  useFrame(({ camera: cam, viewport, clock, gl, scene: rootScene }, delta) => {
    if (!visible.current) return
    const dt = Math.min(0.05, delta),
      t = clock.elapsedTime
    const c = control,
      s = c.scroll
    const k = c.reduced ? 1 : 1 - Math.exp(-dt * 13)
    const idle =
      c.reduced || c.pointers.size
        ? 0
        : T.MathUtils.smoothstep(performance.now() - c.time, 1200, 2300)
    const spin = c.reduced ? 0 : -c.direction * 0.5
    c.yaw += dt * spin
    c.ry += dt * spin
    if (!c.pointers.size) {
      c.yaw += dt * c.vx
      c.pitch += dt * c.vy
      c.vx *= Math.exp(-dt * 5)
      c.vy *= Math.exp(-dt * 5)
    }
    const tau = Math.PI * 2
    if (c.yaw > Math.PI || c.yaw < -Math.PI) {
      const shift = Math.round(c.yaw / tau) * tau
      c.yaw -= shift
      c.ry -= shift
    }
    const ease = c.pointers.size ? 1 : k
    c.x += (c.panX - c.x) * ease
    c.y += (c.panY - c.y) * ease
    c.rx += (c.pitch - c.rx) * ease
    c.ry += (c.yaw - c.ry) * ease
    c.scale += (c.zoom - c.scale) * k
    cam.position.z = 10.76 - s * 0.9
    cam.position.y = s * 0.6
    cam.lookAt(0, 0, 0)
    const width = viewport.width,
      height = viewport.height
    const size = Math.min(1, width / (height * 0.72))
    const roughScale = 1 - 0.16 * s

    rig.cans.forEach((can, i) => {
      const m = motion.current[i]
      const diff = m.goal - m.x
      m.x +=
        Math.sign(diff) *
        Math.min(Math.abs(diff), c.reduced ? 2 : dt * (1.4 + Math.abs(diff) * 2.6))
      const u = m.x
      can.visible = Math.abs(u) < 0.999
      if (!can.visible) return
      const shift = width * 0.86
      can.position.set(
        c.x * width + u * shift,
        c.y * height + 0.055 + Math.sin(t * 1.5) * 0.055 * idle + u * 0.4,
        0,
      )
      can.rotation.set(
        0.298 + c.rx + 0.023 * idle * Math.sin(t * 1.13) + s * 0.25,
        c.ry + u * 3.6 + s * Math.PI * 2,
        -0.248 + s * 0.42 + u * 0.62,
        'ZXY',
      )
      can.scale.setScalar(size * (1 - Math.abs(u) * 0.42) * c.scale * (1 - s * 0.28))
      rig.labelMats[i].uniforms.uRoughScale.value = roughScale
    })

    uniforms.uSplit.value.set(1 / gl.domElement.height, c.boundary)
    gl.render(rootScene, cam)

    rig.cans.forEach((can, i) => {
      const shadow = shadows.current[i]
      if (shadow) projectShadow(shadow, can, cam, motion.current[i].x, c.boundary)
    })
  }, 1)

  return rig.cans.map((can, i) => <primitive key={products[i].id} object={can} dispose={null} />)
})

export default memo(function Viewer(props: Props) {
  const shadows = useRef<(HTMLDivElement | null)[]>([])
  const visible = useRef(true)
  const [mode, setMode] = useState<'none' | 'hw' | 'sw'>('none')
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const probe = document.createElement('canvas')
    const gl = probe.getContext('webgl2')
    if (gl) {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info')
      const renderer = dbg
        ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
        : String(gl.getParameter(gl.RENDERER) || '')
      const sw = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      setMode(sw ? 'sw' : 'hw')
    }
    const el = root.current!
    const syncVisible = () => {
      const rect = el.getBoundingClientRect()
      visible.current = rect.bottom > -600 && rect.top < innerHeight + 600
    }
    syncVisible()
    const observer = new IntersectionObserver(
      ([e]) => {
        visible.current = e.isIntersecting
      },
      { rootMargin: '600px 0px' },
    )
    observer.observe(el)
    window.addEventListener('scroll', syncVisible, { passive: true })
    window.addEventListener('resize', syncVisible)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', syncVisible)
      window.removeEventListener('resize', syncVisible)
    }
  }, [])

  const software = mode === 'sw'

  return (
    <div className="webgl" ref={root}>
      {products.map(({ id }, i) => (
        <div
          key={id}
          ref={(el) => {
            shadows.current[i] = el
          }}
          className="shadow"
          aria-hidden="true"
        />
      ))}
      {mode !== 'none' && (
        <Canvas
          dpr={software ? 1 : 1.5}
          camera={{ position: [0, 0, 10.76], fov: 32, near: 0.2, far: 35 }}
          gl={{
            alpha: true,
            antialias: !software,
            powerPreference: 'high-performance',
            toneMapping: T.NoToneMapping,
          }}
          frameloop="always"
        >
          <Suspense fallback={null}>
            <Model {...props} shadows={shadows} visible={visible} software={software} />
          </Suspense>
        </Canvas>
      )}
    </div>
  )
})
