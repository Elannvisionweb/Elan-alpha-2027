// @ts-nocheck — ported untyped from the ELAN beta campus map (JS); see src/campus/README.md
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { MapControls } from 'three/examples/jsm/controls/MapControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { buildingGeometry, mergedFlatPolygons, mergedRibbons, outlineGeometry, perimeterSkirtGeometry, ribbonGeometry } from './geometryBuilders'
import { CATEGORY_META } from '../lib/campusSearch'
import { mix, PAL } from '../../lib/palette'
import { prefersReducedMotion } from '../../lib/device'
import BoundaryWall from './BoundaryWall'
import CampusModel from './CampusModel'
import FestDressing from './FestDressing'
import FestNight from './FestNight'

/**
 * The campus map's own WebGL canvas. Fest night is the only look: a moonlit sky in the palette's colours,
 * a hemisphere fill and one directional moonlight (the only real lights; it casts shadows on the high tier
 * only). The canvas renders on demand: frames run while the camera moves, chunks stream or something animates.
 * It lives inside the lazily loaded campus page, so none of this reaches the landing bundle.
 */
const VEHICLE = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'service', 'living_street'])
const isClick = (e) => (e.delta ?? 0) < 6

// fest night, in palette roles: blue-violet moonlight keeps roads and roofs readable; lit windows and lamps carry the mood
const NIGHT = {
  sky: mix(PAL.surface, PAL.fill, 0.1),
  fog: [6500, 14000],
  hemi: [PAL.fill, mix(PAL.bg, PAL.surface, 0.6), 0.7],
  moon: { color: PAL.fill, intensity: 0.6, offset: [700, 900, -400] },
  env: 0.12,
  ground: mix(PAL.surface, PAL.metal, 0.35),
}
const HIGHLIGHT = PAL.interact

/* ------------------------------------------------------------------ camera */

function CameraRig({ rigRef, home, follow, onUserInteract }) {
  const { camera, gl, invalidate } = useThree()
  const controls = useRef()
  const anim = useRef(null)
  const followRef = useRef(follow)
  followRef.current = follow
  const interactRef = useRef(onUserInteract)
  interactRef.current = onUserInteract

  useEffect(() => {
    const c = new MapControls(camera, gl.domElement)
    c.enableDamping = true
    c.dampingFactor = 0.08
    c.minDistance = 20
    c.maxDistance = 4500
    c.maxPolarAngle = 1.48
    c.zoomToCursor = true
    c.target.set(home.target.x, 0, home.target.z)
    camera.position.set(home.position.x, home.position.y, home.position.z)
    c.update()
    const onStart = () => {
      anim.current = null
      interactRef.current?.()
    }
    c.addEventListener('start', onStart)
    c.addEventListener('change', invalidate)
    controls.current = c
    invalidate()
    return () => {
      c.removeEventListener('start', onStart)
      c.removeEventListener('change', invalidate)
      c.dispose()
    }
  }, [camera, gl, home, invalidate])

  // imperative API used by the page's buttons
  useEffect(() => {
    const flyTo = ({ x, z }, distance, polar = 0.9, azimuth) => {
      const c = controls.current
      if (!c) return
      const sph = new THREE.Spherical().setFromVector3(camera.position.clone().sub(c.target))
      sph.radius = distance ?? Math.min(sph.radius, 350)
      sph.phi = polar
      if (azimuth !== undefined) sph.theta = azimuth
      const to = new THREE.Vector3(x, 0, z)
      anim.current = { t: 0, fromTarget: c.target.clone(), toTarget: to, fromPos: camera.position.clone(), toPos: to.clone().add(new THREE.Vector3().setFromSpherical(sph)) }
      invalidate()
    }
    rigRef.current = {
      flyTo,
      reset: () => {
        const c = controls.current
        if (!c) return
        anim.current = {
          t: 0,
          fromTarget: c.target.clone(),
          toTarget: new THREE.Vector3(home.target.x, 0, home.target.z),
          fromPos: camera.position.clone(),
          toPos: new THREE.Vector3(home.position.x, home.position.y, home.position.z),
        }
        invalidate()
      },
      zoom: (factor) => {
        const c = controls.current
        if (!c) return
        const off = camera.position.clone().sub(c.target)
        const len = THREE.MathUtils.clamp(off.length() * factor, c.minDistance, c.maxDistance)
        flyTo({ x: c.target.x, z: c.target.z }, len, new THREE.Spherical().setFromVector3(off).phi)
      },
      setView: (mode) => {
        const c = controls.current
        if (!c) return
        const t = { x: c.target.x, z: c.target.z }
        if (mode === 'ground') flyTo(t, 90, 1.35)
        else flyTo(t, 900, 0.75)
      },
    }
    // dev server with ?qa only (see QAProbe): lets scripts frame a spot for screenshots
    if (import.meta.env.DEV && new URLSearchParams(window.location.search).has('qa')) window.__campusQA = { ...(window.__campusQA ?? {}), rig: rigRef.current }
  }, [camera, home, invalidate, rigRef])

  useFrame((_, dt) => {
    const c = controls.current
    if (!c) return
    let moving = false
    if (anim.current) {
      const a = anim.current
      a.t = Math.min(1, a.t + Math.min(dt, 0.1) / 0.9)
      const k = 1 - Math.pow(1 - a.t, 3)
      c.target.lerpVectors(a.fromTarget, a.toTarget, k)
      camera.position.lerpVectors(a.fromPos, a.toPos, k)
      if (a.t >= 1) anim.current = null
      moving = true
    } else if (followRef.current) {
      // Follow Me: glide the target to the user; keep the camera offset
      const f = followRef.current
      const s = 1 - Math.exp(-Math.min(dt, 0.1) * 3)
      const dx = (f.x - c.target.x) * s
      const dz = (f.z - c.target.z) * s
      if (Math.abs(dx) + Math.abs(dz) > 0.001) {
        c.target.x += dx
        c.target.z += dz
        camera.position.x += dx
        camera.position.z += dz
        moving = true
      }
    }
    if (c.update(dt) || moving) invalidate() // damping still settling
    // adaptive near plane: keeps depth precision high when zoomed out (ground, roads and markings are cm apart)
    const near = THREE.MathUtils.clamp(camera.position.distanceTo(c.target) / 150, 0.5, 30)
    if (Math.abs(near - camera.near) / camera.near > 0.15) {
      camera.near = near
      camera.updateProjectionMatrix()
    }
  })
  return null
}

/* ------------------------------------------------------------------ simplified layers (before / without the model) */

const Ground = memo(function Ground({ boundary, hideFill }) {
  const geo = useMemo(() => mergedFlatPolygons([boundary], 0.02), [boundary])
  const outline = useMemo(() => outlineGeometry(boundary, 0.3), [boundary])
  useEffect(
    () => () => {
      geo?.dispose()
      outline.dispose()
    },
    [geo, outline],
  )
  return (
    <group>
      {/* kept well below the campus ground: a few cm would z-fight in distant views */}
      <mesh rotation-x={-Math.PI / 2} position-y={-1.5} receiveShadow>
        <planeGeometry args={[14000, 14000]} />
        <meshStandardMaterial color={NIGHT.ground} roughness={1} polygonOffset polygonOffsetFactor={2} polygonOffsetUnits={8} />
      </mesh>
      {geo && !hideFill && (
        <mesh geometry={geo} receiveShadow>
          <meshStandardMaterial color={mix(PAL.poison, PAL.surface, 0.75)} roughness={0.95} />
        </mesh>
      )}
      {!hideFill && (
        <line geometry={outline}>
          <lineBasicMaterial color={HIGHLIGHT} transparent opacity={0.85} />
        </line>
      )}
    </group>
  )
})

const AREA_COLOUR = { sports: mix(PAL.poison, PAL.surface, 0.65), parking: mix(PAL.metal, PAL.surface, 0.5), venue: mix(PAL.hot, PAL.surface, 0.6) }
const Areas = memo(function Areas({ areas }) {
  const groups = useMemo(() => {
    const by = {}
    for (const a of areas) (by[a.category] ??= []).push(a)
    return Object.entries(by).map(([cat, list]) => ({ cat, geo: mergedFlatPolygons(list.map((a) => a.model.footprint), cat === 'green' ? 0.05 : 0.08) }))
  }, [areas])
  useEffect(() => () => groups.forEach((g) => g.geo?.dispose()), [groups])
  return groups.map(({ cat, geo }) =>
    geo ? (
      <mesh key={cat} geometry={geo} receiveShadow>
        <meshStandardMaterial color={AREA_COLOUR[cat] ?? mix(PAL.poison, PAL.surface, 0.72)} roughness={0.9} />
      </mesh>
    ) : null,
  )
})

const Roads = memo(function Roads({ roads }) {
  const { road, walk } = useMemo(() => {
    const r = []
    const w = []
    for (const x of roads) (VEHICLE.has(x.type) ? r : w).push({ points: x.model, width: x.width })
    return { road: mergedRibbons(r, 0.12), walk: mergedRibbons(w, 0.16) }
  }, [roads])
  useEffect(
    () => () => {
      road?.dispose()
      walk?.dispose()
    },
    [road, walk],
  )
  return (
    <group>
      {road && (
        <mesh geometry={road} receiveShadow>
          <meshStandardMaterial color={mix(PAL.bg, PAL.metal, 0.4)} roughness={0.85} />
        </mesh>
      )}
      {walk && (
        <mesh geometry={walk} receiveShadow>
          <meshStandardMaterial color={mix(PAL.canvasB, PAL.surface, 0.4)} roughness={0.8} />
        </mesh>
      )}
    </group>
  )
})

/* ------------------------------------------------------------------ buildings: picking overlays (and the simplified massing) */

const modelHeight = (b) => {
  const floors = b.levels || Math.max(1, Math.round((b.height - 0.45) / 3.3))
  return 0.45 + floors * 3.3 + 1.0
}

const BUILDING_HALO_FRAG = /* glsl */ `
  uniform vec3 uRim;
  uniform vec3 uGlow;
  uniform float uPulse;
  varying vec2 vUv;
  void main() {
    float k = 1.0 - vUv.y;
    float falloff = pow(k, 2.2);
    float rim = smoothstep(0.78, 1.0, k);
    vec3 col = mix(uGlow, uRim, rim);
    float alpha = (falloff * 0.58 + rim * 0.38) * (0.88 + 0.12 * uPulse);
    gl_FragColor = vec4(col, alpha);
  }
`

const BEAM_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

function footprintCenter(pts) {
  let sx = 0
  let sz = 0
  for (const p of pts) {
    sx += p.x
    sz += p.z
  }
  const n = Math.max(1, pts.length)
  return [sx / n, sz / n]
}

const ignoreRay = () => null

function SelectedBuildingMark({ b, top }) {
  const { invalidate } = useThree()
  const marker = useRef()
  const ring = useRef()
  const skirt = useMemo(() => perimeterSkirtGeometry(b.model.footprint, 6.5, 0.45), [b])
  const rim = useMemo(() => outlineGeometry(b.model.footprint, 0.52), [b])
  const haloMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: BEAM_VERT,
        fragmentShader: BUILDING_HALO_FRAG,
        uniforms: {
          uRim: { value: new THREE.Color(PAL.lightHalo) },
          uGlow: { value: new THREE.Color(PAL.hot) },
          uPulse: { value: 1 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    [],
  )
  useEffect(() => () => skirt?.dispose(), [skirt])
  useEffect(() => () => rim.dispose(), [rim])
  useEffect(() => () => haloMat.dispose(), [haloMat])
  useEffect(() => {
    invalidate()
    if (prefersReducedMotion()) return
    const id = window.setInterval(invalidate, 40)
    return () => window.clearInterval(id)
  }, [invalidate])
  useFrame((state) => {
    const t = state.clock.elapsedTime
    haloMat.uniforms.uPulse.value = 0.5 + 0.5 * Math.sin(t * 2.6)
    if (marker.current) {
      marker.current.position.y = Math.sin(t * 2.2) * 0.7
      marker.current.rotation.y = t * 1.1
    }
    if (ring.current) {
      const s = 1 + 0.1 * Math.sin(t * 2.6)
      ring.current.scale.setScalar(s)
    }
  })
  const [cx, cz] = useMemo(() => footprintCenter(b.model.footprint), [b])
  return (
    <group>
      {skirt && <mesh geometry={skirt} material={haloMat} renderOrder={4} raycast={ignoreRay} />}
      <line geometry={rim} renderOrder={5} raycast={ignoreRay}>
        <lineBasicMaterial color={PAL.lightHalo} transparent opacity={0.95} />
      </line>
      <group position={[cx, top + 6.5, cz]} raycast={ignoreRay}>
        <mesh position-y={-3} raycast={ignoreRay}>
          <cylinderGeometry args={[0.14, 1.4, 7.5, 12, 1, true]} />
          <meshBasicMaterial color={PAL.lightHalo} transparent opacity={0.14} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
        </mesh>
        <mesh ref={ring} position-y={-6.4} rotation-x={-Math.PI / 2} raycast={ignoreRay}>
          <ringGeometry args={[2.1, 2.7, 32]} />
          <meshBasicMaterial color={PAL.lightHalo} transparent opacity={0.7} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
        </mesh>
        <group ref={marker}>
          <mesh scale={[1.35, 2.1, 1.35]} raycast={ignoreRay}>
            <octahedronGeometry args={[1, 0]} />
            <meshBasicMaterial color={PAL.hot} toneMapped={false} />
          </mesh>
          <mesh scale={[1.7, 2.5, 1.7]} raycast={ignoreRay}>
            <octahedronGeometry args={[1, 0]} />
            <meshBasicMaterial color={PAL.lightHalo} wireframe transparent opacity={0.7} toneMapped={false} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

const Building = memo(function Building({ b, selected, hovered, onSelect, onHover, shadows, ghost, ghostHeight }) {
  const top = ghost ? (ghostHeight ?? modelHeight(b)) : b.height
  const geo = useMemo(() => buildingGeometry(b.model.footprint, top), [b, top])
  const hoverOutline = useMemo(() => (hovered && !selected ? outlineGeometry(b.model.footprint, 0.48) : null), [b, hovered, selected])
  useEffect(() => () => geo.dispose(), [geo])
  useEffect(() => () => hoverOutline?.dispose(), [hoverOutline])
  const base = CATEGORY_META[b.category]?.color ?? PAL.metal
  const color = useMemo(() => new THREE.Color(base).lerp(new THREE.Color(PAL.canvasB), 0.55), [base])
  return (
    <group>
      <mesh
        geometry={geo}
        castShadow={shadows && !ghost}
        receiveShadow={shadows && !ghost}
        renderOrder={ghost ? 4 : 0}
        onClick={(e) => {
          if (!isClick(e)) return
          e.stopPropagation()
          onSelect(b.id)
        }}
        onPointerOver={(e) => {
          e.stopPropagation()
          onHover(b.id)
        }}
        onPointerOut={() => onHover(null)}
      >
        {ghost ? (
          // invisible picking volume: selection/hover render cleanly on the ground + roof so the 3D building stays sharp
          <meshBasicMaterial transparent opacity={0} colorWrite={false} depthWrite={false} />
        ) : (
          <meshStandardMaterial
            color={color}
            emissive={base}
            emissiveIntensity={selected ? 0.55 : hovered ? 0.3 : 0.08}
            roughness={0.55}
            metalness={0.1}
            transparent={b.heightSource === 'placeholder'}
            opacity={b.heightSource === 'placeholder' ? 0.82 : 1}
          />
        )}
      </mesh>
      {hoverOutline && (
        <line geometry={hoverOutline} renderOrder={5} raycast={ignoreRay}>
          <lineBasicMaterial color={PAL.lightHalo} transparent opacity={0.75} />
        </line>
      )}
      {selected && <SelectedBuildingMark b={b} top={top} />}
    </group>
  )
})

const Buildings = memo(function Buildings({ buildings, selectedId, hoveredId, onSelect, onHover, shadows, ghost, heights }) {
  return buildings.map((b) => (
    <Building key={b.id} b={b} selected={b.id === selectedId} hovered={b.id === hoveredId} onSelect={onSelect} onHover={onHover} shadows={shadows} ghost={ghost} ghostHeight={heights?.[b.id]?.top} />
  ))
})

/* ------------------------------------------------------------------ facility pins */

const FacilityPins = memo(function FacilityPins({ facilities, onSelect, selectedId }) {
  const pinGeo = useMemo(() => {
    const g = new THREE.ConeGeometry(2.2, 7, 12)
    g.rotateX(Math.PI)
    g.translate(0, 3.5, 0)
    return g
  }, [])
  useEffect(() => () => pinGeo.dispose(), [pinGeo])
  const groups = useMemo(() => {
    const by = {}
    for (const f of facilities) (by[f.category] ??= []).push(f)
    return Object.entries(by)
  }, [facilities])
  return groups.map(([cat, list]) => <PinGroup key={cat} cat={cat} list={list} geo={pinGeo} onSelect={onSelect} selectedId={selectedId} />)
})

function PinGroup({ cat, list, geo, onSelect, selectedId }) {
  const ref = useRef()
  const { invalidate } = useThree()
  useEffect(() => {
    const m = new THREE.Matrix4()
    list.forEach((f, i) => {
      const s = f.id === selectedId ? 1.8 : 1
      m.makeScale(s, s, s).setPosition(f.model.x, 1.5, f.model.z)
      ref.current.setMatrixAt(i, m)
    })
    ref.current.instanceMatrix.needsUpdate = true
    ref.current.computeBoundingSphere()
    invalidate()
  }, [list, selectedId, invalidate])
  const c = CATEGORY_META[cat]?.color ?? PAL.text
  return (
    <instancedMesh
      ref={ref}
      args={[geo, undefined, list.length]}
      onClick={(e) => {
        if (!isClick(e)) return
        e.stopPropagation()
        onSelect(list[e.instanceId].id)
      }}
    >
      <meshStandardMaterial color={c} emissive={c} emissiveIntensity={0.6} />
    </instancedMesh>
  )
}

/* ------------------------------------------------------------------ user marker */

const USER = mix(PAL.interact, PAL.fill, 0.4)
const WEAK = PAL.lightHalo

function UserMarker({ user }) {
  const group = useRef()
  const acc = useRef()
  const pulse = useRef()
  const arrow = useRef()
  const dot = useRef()
  const target = useRef(null)
  target.current = user
  const initialised = useRef(false)

  useFrame((state, dt) => {
    const u = target.current
    if (!u || !group.current) return
    const g = group.current
    if (!initialised.current) {
      g.position.set(u.x, 0, u.z)
      initialised.current = true
    }
    const s = 1 - Math.exp(-Math.min(dt, 0.1) * 4)
    g.position.x += (u.x - g.position.x) * s
    g.position.z += (u.z - g.position.z) * s
    const r = Math.max(2, u.accuracy)
    acc.current.scale.setScalar(acc.current.scale.x + (r - acc.current.scale.x) * s)
    // keep the dot and arrow a constant on-screen size so they never vanish when zoomed out
    const k = THREE.MathUtils.clamp(state.camera.position.distanceTo(g.position) / 140, 0.6, 12)
    dot.current.scale.setScalar(k)
    const t = (state.clock.elapsedTime % 2) / 2
    pulse.current.scale.setScalar((4 + t * 10) * k)
    pulse.current.material.opacity = 0.5 * (1 - t)
    if (arrow.current) {
      arrow.current.visible = u.heading !== null
      if (u.heading !== null) arrow.current.rotation.y = -THREE.MathUtils.degToRad(u.heading)
    }
    state.invalidate() // the pulse animates while the marker is shown
  })

  if (!user) return null
  const weak = user.quality === 'poor'
  return (
    <group ref={group} renderOrder={10}>
      <mesh ref={acc} rotation-x={-Math.PI / 2} position-y={0.4} scale={Math.max(2, user.accuracy)}>
        <circleGeometry args={[1, 48]} />
        <meshBasicMaterial color={weak ? WEAK : USER} transparent opacity={0.16} depthWrite={false} />
      </mesh>
      <mesh ref={pulse} rotation-x={-Math.PI / 2} position-y={0.45}>
        <ringGeometry args={[0.9, 1, 48]} />
        <meshBasicMaterial color={USER} transparent opacity={0.4} depthWrite={false} />
      </mesh>
      {/* depthTest off: the user's position stays visible through buildings */}
      <group ref={dot} position-y={3}>
        <mesh renderOrder={20}>
          <sphereGeometry args={[3.4, 24, 16]} />
          <meshBasicMaterial color={USER} depthTest={false} transparent />
        </mesh>
        <mesh renderOrder={21}>
          <sphereGeometry args={[2.3, 24, 16]} />
          <meshBasicMaterial color="#ffffff" depthTest={false} transparent />
        </mesh>
        <group ref={arrow}>
          <mesh position-z={-6.5} rotation-x={-Math.PI / 2} renderOrder={20}>
            <coneGeometry args={[2.6, 5, 3]} />
            <meshBasicMaterial color={USER} depthTest={false} transparent />
          </mesh>
        </group>
      </group>
    </group>
  )
}

/* ------------------------------------------------------------------ route */

function RouteLayer({ route }) {
  const { invalidate } = useThree()
  const geos = useMemo(() => {
    if (!route) return null
    const main = ribbonGeometry(route.model, 4, 0.5)
    const access = route.access
      .filter((a) => a.length > 1)
      .map((a) => ribbonGeometry(a.model, 1.6, 0.45))
      .filter(Boolean)
    // chevrons every ~18 m
    const chevrons = []
    const pts = route.model
    let acc = 0
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i].x - pts[i - 1].x
      const dz = pts[i].z - pts[i - 1].z
      const L = Math.hypot(dx, dz)
      let d = 18 - (acc % 18)
      while (d < L) {
        chevrons.push({ x: pts[i - 1].x + (dx * d) / L, z: pts[i - 1].z + (dz * d) / L, rot: Math.atan2(dx, dz) })
        d += 18
      }
      acc += L
    }
    return { main, access, chevrons }
  }, [route])
  useEffect(
    () => () => {
      geos?.main?.dispose()
      geos?.access.forEach((g) => g.dispose())
    },
    [geos],
  )

  const chev = useRef()
  const chevGeo = useMemo(() => {
    const g = new THREE.ConeGeometry(1.4, 3, 3)
    g.rotateX(Math.PI / 2)
    return g
  }, [])
  useEffect(() => () => chevGeo.dispose(), [chevGeo])
  useEffect(() => {
    invalidate()
    if (!chev.current || !geos) return
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    geos.chevrons.forEach((c, i) => {
      q.setFromAxisAngle(up, c.rot)
      m.compose(new THREE.Vector3(c.x, 0.9, c.z), q, new THREE.Vector3(1, 0.4, 1))
      chev.current.setMatrixAt(i, m)
    })
    chev.current.count = geos.chevrons.length
    chev.current.instanceMatrix.needsUpdate = true
  }, [geos, invalidate])

  if (!geos?.main) return null
  const end = route.model[route.model.length - 1]
  const dest = route.destinationModel ?? end
  return (
    <group>
      <mesh geometry={geos.main} renderOrder={5}>
        <meshBasicMaterial color={PAL.interact} transparent opacity={0.95} depthWrite={false} />
      </mesh>
      {geos.access.map((g, i) => (
        <mesh key={i} geometry={g} renderOrder={5}>
          <meshBasicMaterial color={PAL.interact} transparent opacity={0.35} depthWrite={false} />
        </mesh>
      ))}
      <instancedMesh ref={chev} args={[chevGeo, undefined, Math.max(1, geos.chevrons.length)]} renderOrder={6}>
        <meshBasicMaterial color={PAL.lightCore} />
      </instancedMesh>
      <group position={[dest.x, 0, dest.z]}>
        <mesh position-y={20}>
          <cylinderGeometry args={[0.6, 0.6, 40, 8]} />
          <meshBasicMaterial color={PAL.hot} transparent opacity={0.8} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} position-y={0.6}>
          <ringGeometry args={[5, 7, 40]} />
          <meshBasicMaterial color={PAL.hot} />
        </mesh>
      </group>
    </group>
  )
}

/* ------------------------------------------------------------------ labels (DOM overlay, no React re-render per frame) */

// the map's own UI: a label under any of these is hidden rather than drawn through the panel (phones especially,
// where the controls, the landmark rail and the details sheet cover much of the screen)
const KEEP_OUT = '.cmap__head, .cmap__actions, .cmap__controls, .cmap__rail, .cmap__side.is-open, .cmap__details, .cmap__nav, .cmap__chip, .cmap__gps'
const hits = (a, b) => !(a.x1 < b.x0 || a.x0 > b.x1 || a.y1 < b.y0 || a.y0 > b.y1)

function LabelProjector({ labels, overlayRef }) {
  const { camera, size, invalidate } = useThree()
  const last = useRef(-1)
  const sizes = useRef([]) // each label's real box, measured once per label set (text length guesses ran short)
  const keep = useRef({ at: -1, rects: [] })
  const v = useMemo(() => new THREE.Vector3(), [])
  // new labels (selection, data) need one projection even if the camera is still
  useEffect(() => {
    last.current = -1
    sizes.current = []
    keep.current.at = -1
    invalidate()
  }, [labels, size, invalidate])
  // a panel opening or closing while the camera rests: re-place the labels once around it
  useEffect(() => {
    const root = overlayRef.current?.closest('.cmap')
    if (!root || typeof MutationObserver === 'undefined') return
    let settle = 0
    const again = () => {
      keep.current.at = -1
      last.current = -1
      invalidate()
    }
    const mo = new MutationObserver(() => {
      again()
      // and once more after the search panel's 0.5 s slide has landed
      clearTimeout(settle)
      settle = window.setTimeout(again, 560)
    })
    mo.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] })
    return () => {
      mo.disconnect()
      clearTimeout(settle)
    }
  }, [overlayRef, invalidate])
  useFrame((state) => {
    const t = state.clock.elapsedTime
    if (t - last.current < 0.06) {
      invalidate() // the canvas renders on demand: make sure the latest camera gets projected
      return
    }
    last.current = t
    const el = overlayRef.current
    if (!el) return
    const nodes = el.children
    // all reads before any writes: one layout at most, never a read-write ping-pong
    if (sizes.current.length !== nodes.length) sizes.current = Array.from(nodes, (n) => [n.offsetWidth || 120, n.offsetHeight || 24])
    if (t - keep.current.at > 0.25) {
      keep.current.at = t
      const o = el.getBoundingClientRect()
      const root = el.closest('.cmap') ?? document
      keep.current.rects = Array.from(root.querySelectorAll(KEEP_OUT), (n) => n.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0)
        .map((r) => ({ x0: r.left - o.left - 4, x1: r.right - o.left + 4, y0: r.top - o.top - 4, y1: r.bottom - o.top + 4 }))
    }
    const placed = []
    const blocked = keep.current.rects
    for (let i = 0; i < labels.length && i < nodes.length; i++) {
      const l = labels[i]
      const node = nodes[i]
      v.set(l.x, l.y, l.z)
      const d = camera.position.distanceTo(v)
      const visibleByZoom = l.priority >= 3 || d < (l.priority === 2 ? 1400 : 650)
      v.project(camera)
      const sx = (v.x * 0.5 + 0.5) * size.width
      const sy = (-v.y * 0.5 + 0.5) * size.height
      let show = v.z < 1 && sx > -50 && sx < size.width + 50 && sy > -20 && sy < size.height + 20 && visibleByZoom
      if (show) {
        // the label hangs above its point (translate -100%), with a little air around it
        const [w, h] = sizes.current[i] ?? [l.width, 24]
        const box = { x0: sx - w / 2 - 3, x1: sx + w / 2 + 3, y0: sy - h - 2, y1: sy + 2 }
        if (blocked.some((b) => hits(box, b))) show = false
        else if (l.priority < 4 && placed.some((b) => hits(box, b))) show = false
        else placed.push(box)
      }
      node.style.transform = `translate(-50%, -100%) translate(${sx}px, ${sy}px)`
      node.style.opacity = show ? '1' : '0'
      node.style.pointerEvents = show ? 'auto' : 'none'
    }
  })
  return null
}

/* ------------------------------------------------------------------ environment, tone mapping, QA */

function Atmosphere({ envMap }) {
  const { gl, scene, invalidate } = useThree()
  useEffect(() => {
    gl.toneMapping = THREE.NeutralToneMapping
    gl.toneMappingExposure = 1
    scene.background = new THREE.Color(NIGHT.sky)
    scene.fog = new THREE.Fog(NIGHT.sky, NIGHT.fog[0], NIGHT.fog[1])
    scene.environmentIntensity = NIGHT.env
    let env = null
    let pmrem = null
    if (envMap) {
      pmrem = new THREE.PMREMGenerator(gl)
      const room = new RoomEnvironment()
      env = pmrem.fromScene(room, 0.04).texture
      room.dispose?.()
      scene.environment = env
    }
    invalidate()
    return () => {
      scene.environment = null
      env?.dispose()
      pmrem?.dispose()
    }
  }, [gl, scene, envMap, invalidate])
  return null
}

// dev server with ?qa=1 only: lets scripts and the browser check read renderer stats (never in a production build,
// where it would hand any visitor's console the live renderer, scene and camera)
function QAProbe() {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    if (!import.meta.env.DEV || !new URLSearchParams(window.location.search).has('qa')) return
    window.__campusQA = { ...(window.__campusQA ?? {}), gl, scene, camera }
    return () => {
      delete window.__campusQA
    }
  }, [gl, scene, camera])
  return null
}

/* ------------------------------------------------------------------ root */

export default function CampusScene({
  data,
  modelData,
  selectedId,
  hoveredId,
  onSelect,
  onHover,
  visibleFacilities,
  user,
  route,
  follow,
  rigRef,
  onUserInteract,
  labels,
  overlayRef,
  quality,
  tier,
  detailed,
  modelRoles,
  onModelStatus,
}) {
  const home = modelData.home
  const lowPower = quality === 'low'
  const shadows = tier.shadows
  const has = (role) => Boolean(detailed && modelRoles?.has(role))
  const realistic = has('ground')
  // heights of the exported buildings, so picking/highlight overlays fit the model
  const [heights, setHeights] = useState(null)
  const handleModelStatus = useCallback(
    (s) => {
      if (s?.modelHeights) setHeights(s.modelHeights)
      onModelStatus?.(s)
    },
    [onModelStatus],
  )
  return (
    <Canvas
      frameloop="demand"
      shadows={shadows}
      dpr={tier.dpr}
      // MSAA on every tier: the map is all long straight edges (blocks, roads, walls), which stair-step without it,
      // and it is cheap here (measured on an integrated GPU at the low tier: ~10 ms a frame while panning, vs ~8)
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ fov: 45, near: 1, far: 20000, position: [home.position.x, home.position.y, home.position.z] }}
      onPointerMissed={(e) => e.type === 'click' && onSelect(null)}
      style={{ position: 'absolute', inset: 0 }}
    >
      <Atmosphere envMap={!lowPower} />
      <hemisphereLight args={[NIGHT.hemi[0], NIGHT.hemi[1], NIGHT.hemi[2]]} />
      <directionalLight
        color={NIGHT.moon.color}
        intensity={NIGHT.moon.intensity}
        position={[home.target.x + NIGHT.moon.offset[0], NIGHT.moon.offset[1], home.target.z + NIGHT.moon.offset[2]]}
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-1700}
        shadow-camera-right={1700}
        shadow-camera-top={1700}
        shadow-camera-bottom={-1700}
        shadow-camera-far={3000}
        shadow-bias={-0.0004}
        shadow-normalBias={2.5}
      >
        <object3D attach="target" position={[home.target.x, 0, home.target.z]} />
      </directionalLight>

      <Ground boundary={modelData.boundary} hideFill={realistic} />
      {realistic && <BoundaryWall boundary={modelData.boundary} roads={modelData.roads} shadows={shadows} />}
      {realistic && <FestDressing roads={modelData.roads} buildings={modelData.buildings} areas={modelData.areas} transform={data.transform} shadows={shadows} searchlights />}
      {realistic && <FestNight transform={data.transform} quality={quality} />}
      {!has('ground') && !has('buildings') && <Areas areas={modelData.areas} />}
      {!has('ground') && <Roads roads={modelData.roads} />}
      {detailed && <CampusModel settings={data.settings} lowPower={lowPower} shadows={shadows} onStatus={handleModelStatus} />}
      <Buildings
        buildings={modelData.buildings}
        selectedId={selectedId}
        hoveredId={hoveredId}
        onSelect={onSelect}
        onHover={onHover}
        shadows={shadows}
        ghost={has('buildings')}
        heights={heights}
      />
      <FacilityPins facilities={visibleFacilities} onSelect={onSelect} selectedId={selectedId} />
      <RouteLayer route={route} />
      <UserMarker user={user} />
      <CameraRig rigRef={rigRef} home={home} follow={follow} onUserInteract={onUserInteract} />
      <LabelProjector labels={labels} overlayRef={overlayRef} />
      <QAProbe />
    </Canvas>
  )
}
