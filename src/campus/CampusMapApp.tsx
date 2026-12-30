// @ts-nocheck — ported untyped from the ELAN beta campus map (JS); see src/campus/README.md
import { Component, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { detectQuality, hasFastWebGL, hasWebGL, qualitySettings } from '../lib/device'
import { lockScroll } from '../lib/motion'
import { loadCampusData } from './lib/campusData'
import { useLiveLocation } from './lib/useLiveLocation'
import { useCampusNavigation } from './lib/useCampusNavigation'
import { createSearchIndex, CATEGORY_META } from './lib/campusSearch'
import { createCampusGraph } from './lib/campusGraph'
import { distanceToPolygon, pointInPolygon } from './lib/geometry2d'
import { formatDistance, formatWalkTime, phraseFor } from './lib/guidance'
import './campus-map.css'
import { evictLanding, lowMemory } from '../lib/evict'

// the 3D scene (three.js, R3F) is its own chunk, fetched once the campus data has arrived
const CampusScene = lazy(() => import('./three/CampusScene'))
// without a GPU behind WebGL (software rendering: ~2 fps measured), or if the 3D scene fails, the map is drawn flat
import CampusFlat from './CampusFlat'

const FILTERS = ['venue', 'food', 'medical', 'washroom', 'water', 'hostel', 'academic', 'library', 'sports', 'parking', 'transport', 'entrance']
const DEFAULT_PINS = new Set(['food', 'medical', 'transport', 'entrance'])

// landmarks for the "Discover IITH" rail and the guided tour (matched by OSM name)
const LANDMARKS = [
  { name: 'Lecture Hall Complex', label: 'Lecture Hall Complex', tag: 'White drums · truss spine' },
  { name: 'Department of Chemical Engineering', label: 'Department of Chemical Engineering', tag: 'Brutalist portal · A Block' },
  { name: 'Department of Civil Engineering', label: 'Department of Civil Engineering', tag: 'Steel exoskeleton · B Block' },
  { name: 'Knowledge Research Centre', label: 'Knowledge Centre', tag: 'Library · arched arcade' },
  { name: 'Sports and Cultural Complex', label: 'SNCC', tag: 'Sports & cultural · vaulted halls' },
  { name: 'Open Amphitheatre, SNCC', label: 'OAT', tag: 'Open amphitheatre' },
  { name: 'Vishveshwaraiah Hostel', label: 'Hostels', tag: 'Wavy terracotta towers' },
  { name: 'BioMed Building', label: 'BT / BM', tag: 'Biotech · Biomedical' },
  { name: 'Technology Research Park (TRP)', label: 'Research Park', tag: 'TRP · concrete & glass' },
  { name: 'Department of Computer Science and Electrical Engineering', label: 'CSE / EE', tag: 'White grid block' },
  { name: 'Administrative Block', label: 'Admin Block', tag: 'Main administration' },
]

// opening camera: polar = angle from straight down (0 = top view), azimuth = direction the camera sits in,
// measured from south (+z) towards east (+x), shiftEast / shiftSouth = metres the look-at point moves from the
// built-up core (towards the fest ground on the football + hockey ground and the giant wheel by Mess A, so they
// open in frame). From the south-south-east the west-facing stage is seen three-quarter on, not from behind.
const HOME_VIEW = { polar: 1.1, azimuth: 0.6, shiftEast: 419, shiftSouth: -163 }

class SceneBoundary extends Component {
  constructor(p) {
    super(p)
    this.state = { error: null }
  }
  static getDerivedStateFromError(error) {
    return { error }
  }
  componentDidCatch() {
    // the page swaps in the flat map (CampusFlat)
    this.props.onError?.()
  }
  render() {
    if (this.state.error && this.props.onError) return null
    if (this.state.error) {
      return (
        <div className="cmap__fallback">
          <h2>The 3D campus could not be displayed</h2>
          <p>{String(this.state.error.message ?? this.state.error)}</p>
          <p>You can still search places and events from the panel.</p>
        </div>
      )
    }
    return this.props.children
  }
}

const GPS_LABEL = {
  idle: 'Location off',
  requesting: 'Waiting for permission…',
  searching: 'Searching for GPS…',
  active: 'GPS active',
  weak: 'Weak signal',
  stale: 'No recent GPS update',
  denied: 'Permission denied',
  unavailable: 'GPS unavailable',
  timeout: 'GPS timed out',
  unsupported: 'Not supported',
  insecure: 'Needs HTTPS',
}

export default function CampusMapApp() {
  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [webgl] = useState(() => hasWebGL())
  // a real GPU: the 3D map. Otherwise (no WebGL, or WebGL drawn in software) the flat one, with the 3D on offer
  const [fastGpu] = useState(() => hasFastWebGL())
  const [flat, setFlat] = useState(() => !fastGpu)
  // a phone or a 4 GB machine gives back the landing's 3D caches before the map takes its own (evict.ts)
  useEffect(() => {
    if (lowMemory()) evictLanding()
  }, [])
  const [quality] = useState(() => detectQuality())
  const tier = qualitySettings[quality]
  const [selectedId, setSelectedId] = useState(null)
  const [hoveredId, setHoveredId] = useState(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState(null)
  const [tab, setTab] = useState('places')
  const [pins, setPins] = useState(DEFAULT_PINS)
  const [mode, setMode] = useState('explore')
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth > 1200)
  const [showGpsIntro, setShowGpsIntro] = useState(false)
  const [showInfo, setShowInfo] = useState(false)
  const [detailed, setDetailed] = useState(true)
  const [modelStatus, setModelStatus] = useState({ state: 'idle', progress: 0, roles: new Set() })
  const [touring, setTouring] = useState(false)
  const rigRef = useRef(null)
  const overlayRef = useRef(null)

  // a full-screen map: the page itself does not scroll while it is open
  useEffect(() => {
    lockScroll(true)
    document.documentElement.classList.add('campus-map-open')
    return () => {
      lockScroll(false)
      document.documentElement.classList.remove('campus-map-open')
      document.body.style.cursor = ''
    }
  }, [])

  const loadData = useCallback(() => {
    setLoadError(null)
    loadCampusData()
      .then(setData)
      .catch((e) => setLoadError(navigator.onLine === false ? 'You appear to be offline.' : e.message))
  }, [])
  useEffect(loadData, [loadData])

  /* ---------- derived model-space data */
  const modelData = useMemo(() => {
    if (!data) return null
    const { transform } = data
    const m = (p) => transform.mapToModel(p.e, p.n)
    const boundary = data.boundary.map(m)
    const xs = boundary.map((p) => p.x)
    const zs = boundary.map((p) => p.z)
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2
    const cz = (Math.min(...zs) + Math.max(...zs)) / 2
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs))
    // open on the built-up core (median of building points), close enough that buildings read
    const med = (a) => {
      const s = [...a].sort((p, q) => p - q)
      return s.length ? s[s.length >> 1] : 0
    }
    const bpts = data.buildings.map((b) => m(b.point))
    const hx = bpts.length ? med(bpts.map((p) => p.x)) : cx
    const hz = bpts.length ? med(bpts.map((p) => p.z)) : cz
    // three-quarter view from the right (east) side: the open plain to the west falls behind the
    // campus instead of filling the left of the frame
    const d = Math.min(700, span * 0.28)
    const polar = HOME_VIEW.polar
    const azimuth = HOME_VIEW.azimuth
    const tx = hx + HOME_VIEW.shiftEast
    const tz = hz + HOME_VIEW.shiftSouth
    return {
      boundary,
      buildings: data.buildings.map((b) => ({ ...b, model: { ...m(b.point), footprint: b.footprint.map(m) } })),
      areas: data.areas.map((a) => ({ ...a, model: { ...m(a.point), footprint: a.footprint.map(m) } })),
      facilities: data.facilities.map((f) => ({ ...f, model: m(f.point) })),
      roads: data.roads.map((r) => ({ ...r, model: r.points.map(([e, n]) => transform.mapToModel(e, n)) })),
      home: {
        target: { x: tx, z: tz },
        position: { x: tx + d * Math.sin(polar) * Math.sin(azimuth), y: d * Math.cos(polar), z: tz + d * Math.sin(polar) * Math.cos(azimuth) },
      },
    }
  }, [data])

  const placesById = useMemo(() => {
    if (!modelData) return new Map()
    return new Map([...modelData.buildings, ...modelData.areas, ...modelData.facilities].map((p) => [p.id, p]))
  }, [modelData])

  const graph = useMemo(() => (data ? createCampusGraph(data.network) : null), [data])

  const searchIndex = useMemo(() => {
    if (!modelData) return null
    const items = [...modelData.buildings, ...modelData.areas.filter((a) => a.name), ...modelData.facilities].map((p) => ({
      ...p,
      name: p.name ?? null,
      searchText: data.eventsByPlace.get(p.id)?.map((e) => e.name).join(' '),
    }))
    return createSearchIndex(items)
  }, [modelData, data])

  /* ---------- GPS */
  const toMap = useCallback((lat, lon) => data?.transform.gpsToMap(lat, lon) ?? null, [data])
  const gps = useLiveLocation({ toMap })
  const userMap = gps.position && gps.position.e !== null ? { e: gps.position.e, n: gps.position.n } : null
  const userModel = useMemo(() => {
    if (!userMap || !data) return null
    const p = data.transform.mapToModel(userMap.e, userMap.n)
    return { ...p, accuracy: gps.position.accuracy * (data.settings.model?.scale ?? 1), heading: gps.position.heading, quality: gps.position.quality }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userMap?.e, userMap?.n, gps.position?.accuracy, gps.position?.heading, data])

  const outside = useMemo(() => {
    if (!userMap || !data) return null
    if (pointInPolygon(userMap, data.boundary)) return null
    const d = distanceToPolygon(userMap, data.boundary)
    return d > 50 ? d : null
  }, [userMap, data])

  /* ---------- navigation */
  const nav = useCampusNavigation({ graph, userPos: userMap, accuracy: gps.position?.accuracy })

  // location disabled or lost while navigating: back to the preview
  const { pause: pauseNav, phase: navPhase } = nav
  useEffect(() => {
    if (navPhase === 'active' && !gps.isTracking) {
      pauseNav()
      setMode('explore')
    }
  }, [navPhase, gps.isTracking, pauseNav])

  const routeModel = useMemo(() => {
    if (!nav.route || !data) return null
    const m = (p) => data.transform.mapToModel(p.e, p.n)
    const r = nav.route
    return {
      model: r.points.map(m),
      access: [r.accessStart, r.accessEnd].map((a) => ({ length: a.length, model: [m(a.from), m(a.to)] })),
      destinationModel: m(r.accessEnd.to),
    }
  }, [nav.route, data])

  // frame a newly planned route (not during live navigation, where Follow Me drives the camera)
  useEffect(() => {
    if (!routeModel || nav.phase !== 'preview') return
    const xs = routeModel.model.map((p) => p.x)
    const zs = routeModel.model.map((p) => p.z)
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2
    const cz = (Math.min(...zs) + Math.max(...zs)) / 2
    const extent = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs))
    setMode('explore')
    rigRef.current?.flyTo({ x: cx, z: cz }, extent * 1.25 + 180, 0.75)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeModel])

  /* ---------- selection / camera */
  const select = useCallback(
    (id, { fly = true } = {}) => {
      setSelectedId(id)
      if (!id) return
      const p = placesById.get(id)
      if (p && fly) {
        setMode('explore')
        rigRef.current?.flyTo(p.model, p.kind === 'facility' ? 160 : 300, 0.95)
      }
      if (window.innerWidth <= 900) setSidebarOpen(false)
    },
    [placesById],
  )
  const onSceneSelect = useCallback((id) => select(id, { fly: false }), [select])
  const onHover = useCallback((id) => {
    setHoveredId(id)
    document.body.style.cursor = id ? 'pointer' : ''
  }, [])
  const onUserInteract = useCallback(() => {
    setMode((m) => (m === 'follow' ? 'explore' : m))
    setTouring(false)
  }, [])

  /* ---------- landmarks + guided tour */
  const landmarks = useMemo(() => {
    if (!modelData) return []
    const all = [...modelData.buildings, ...modelData.areas]
    return LANDMARKS.map((l) => ({ ...l, place: all.find((p) => p.name === l.name) })).filter((l) => l.place)
  }, [modelData])
  const tourIndex = useRef(0)
  const flyToLandmark = useCallback((l, i = 0) => {
    setSelectedId(l.place.id)
    setMode('explore')
    // stays on the right-hand (east) side, varying a little per stop
    rigRef.current?.flyTo(l.place.model, l.place.kind === 'building' ? 230 : 300, 1.0, HOME_VIEW.azimuth - 0.4 + (i % 3) * 0.4)
  }, [])
  useEffect(() => {
    if (!touring || !landmarks.length) return
    const step = () => {
      const i = tourIndex.current % landmarks.length
      flyToLandmark(landmarks[i], i)
      tourIndex.current += 1
    }
    step()
    const id = setInterval(step, 6500)
    return () => clearInterval(id)
  }, [touring, landmarks, flyToLandmark])

  const selected = selectedId ? placesById.get(selectedId) : null

  const visibleFacilities = useMemo(() => {
    if (!modelData) return []
    return modelData.facilities.filter((f) => pins.has(f.category) || f.id === selectedId)
  }, [modelData, pins, selectedId])

  /* ---------- labels */
  const labels = useMemo(() => {
    if (!modelData) return []
    const out = []
    for (const b of modelData.buildings) {
      if (!b.name) continue
      const pri = data.venuePlaceIds.has(b.id) || ['library', 'venue', 'admin', 'medical'].includes(b.category) ? 2 : 1
      out.push({ id: b.id, text: b.name, x: b.model.x, y: b.height + 4, z: b.model.z, priority: b.id === selectedId ? 4 : pri, category: b.category })
    }
    for (const a of modelData.areas) {
      if (!a.name) continue
      out.push({ id: a.id, text: a.name, x: a.model.x, y: 3, z: a.model.z, priority: a.id === selectedId ? 4 : data.venuePlaceIds.has(a.id) ? 2 : 1, category: a.category })
    }
    const sel = selectedId && modelData.facilities.find((f) => f.id === selectedId)
    if (sel) out.push({ id: sel.id, text: sel.displayName, x: sel.model.x, y: 12, z: sel.model.z, priority: 4, category: sel.category })
    out.sort((a, b) => b.priority - a.priority)
    return out.map((l) => ({ ...l, width: Math.min(220, l.text.length * 6.6 + 18) }))
  }, [modelData, data, selectedId])

  const follow = mode === 'follow' && userModel ? { x: userModel.x, z: userModel.z } : null

  const enableGps = () => {
    setShowGpsIntro(false)
    gps.start()
  }
  const recenter = () => userModel && rigRef.current?.flyTo(userModel, 220, 0.9)
  const toggleMode = () => {
    if (mode === 'follow') setMode('explore')
    else if (userModel) {
      setMode('follow')
      rigRef.current?.flyTo(userModel, 200, 0.95)
    }
  }

  /* ---------- search results */
  const results = useMemo(() => (searchIndex ? searchIndex.search(query, { categories: filter ? new Set([filter]) : null, limit: 60 }) : []), [searchIndex, query, filter])
  const eventResults = useMemo(() => {
    if (!data) return []
    const q = query.trim().toLowerCase()
    return data.events.filter((e) => !q || e.name.toLowerCase().includes(q) || e.category.toLowerCase().includes(q))
  }, [data, query])

  const startNavTo = (place) => {
    nav.plan(place)
    setSelectedId(null)
    if (window.innerWidth <= 1200) setSidebarOpen(false)
  }

  const head = (
    <header className="cmap__head">
      <p className="eyebrow">IIT Hyderabad · fest night</p>
      <h1 className="cmap__title display">Campus Map</h1>
    </header>
  )

  /* ---------- render */
  const loading = !data || (!flat && detailed && (modelStatus.state === 'idle' || modelStatus.state === 'loading'))

  return (
    <section className="cmap" data-lenis-prevent aria-label="3D campus map">
      <div className="cmap__canvas">
        {modelData && flat && (
          <CampusFlat
            modelData={modelData}
            venueIds={data.venuePlaceIds}
            selectedId={selectedId}
            hoveredId={hoveredId}
            onSelect={onSceneSelect}
            onHover={onHover}
            visibleFacilities={visibleFacilities}
            user={userModel}
            route={routeModel}
            follow={follow}
            rigRef={rigRef}
            onUserInteract={onUserInteract}
            labels={labels}
            overlayRef={overlayRef}
          />
        )}
        {modelData && !flat && (
          <SceneBoundary onError={() => setFlat(true)}>
            <Suspense fallback={null}>
              <CampusScene
                data={data}
                modelData={modelData}
                selectedId={selectedId}
                hoveredId={hoveredId}
                onSelect={onSceneSelect}
                onHover={onHover}
                visibleFacilities={visibleFacilities}
                user={userModel}
                route={routeModel}
                follow={follow}
                rigRef={rigRef}
                onUserInteract={onUserInteract}
                labels={labels}
                overlayRef={overlayRef}
                quality={quality}
                tier={tier}
                detailed={detailed}
                modelRoles={modelStatus.roles}
                onModelStatus={setModelStatus}
              />
            </Suspense>
          </SceneBoundary>
        )}
        <div className="cmap__labels" ref={overlayRef} aria-hidden="true">
          {labels.map((l) => (
            <button
              key={l.id}
              type="button"
              tabIndex={-1}
              className={`cmap__label${l.priority >= 4 ? ' is-selected' : ''}`}
              style={{ '--dot': CATEGORY_META[l.category]?.color }}
              onClick={() => select(l.id, { fly: false })}
            >
              {l.text}
            </button>
          ))}
        </div>
      </div>

      <div className="cmap__shade" aria-hidden />

      <div className="cmap__bar">
        {head}
        <div className="cmap__actions">
          <button className="btn btn--ghost cmap__btn" onClick={() => setSidebarOpen((o) => !o)} aria-expanded={sidebarOpen} aria-controls="cmap-search">
            Search
          </button>
          {gps.isTracking ? (
            <button className="btn btn--ghost cmap__btn" onClick={gps.stop}>
              Stop location
            </button>
          ) : (
            <button className="btn cmap__btn" onClick={() => setShowGpsIntro(true)}>
              My location
            </button>
          )}
        </div>
      </div>

      {loading && !loadError && (
        <div className="cmap__chip" role="status">
          <span>{!data ? 'Loading the campus…' : `Building the 3D campus… ${Math.round(modelStatus.progress * 100)}%`}</span>
          <i style={{ width: `${data ? Math.round(modelStatus.progress * 100) : 10}%` }} />
        </div>
      )}
      {detailed && modelStatus.state === 'error' && (
        <div className="cmap__chip is-warn" role="status">
          Detailed 3D model unavailable · showing the simplified map
        </div>
      )}
      {loadError && (
        <div className="cmap__chip is-warn" role="alert">
          <span>Could not load campus data: {loadError}</span>
          <button className="cmap__link" onClick={loadData}>
            Retry
          </button>
        </div>
      )}

      {/* search panel */}
      <aside id="cmap-search" className={`cmap__panel cmap__side${sidebarOpen ? ' is-open' : ''}`} aria-label="Search campus">
        <div className="cmap__search">
          <input type="search" placeholder="Search buildings, food, events…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search campus" />
          <button className="cmap__x" onClick={() => setSidebarOpen(false)} aria-label="Close search">
            ✕
          </button>
        </div>
        <div className="cmap__tabs" role="tablist">
          {['places', 'events'].map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'is-active' : ''} onClick={() => setTab(t)}>
              {t === 'places' ? 'Places' : `Events (${data?.events.length ?? 0})`}
            </button>
          ))}
        </div>
        {tab === 'places' && (
          <>
            <div className="cmap__chips">
              {FILTERS.map((c) => (
                <button
                  key={c}
                  className={`cmap__chip-btn${filter === c ? ' is-active' : ''}`}
                  style={{ '--c': CATEGORY_META[c].color }}
                  aria-pressed={filter === c}
                  onClick={() => {
                    setFilter((f) => (f === c ? null : c))
                    setPins((p) => new Set(p).add(c))
                  }}
                >
                  {CATEGORY_META[c].label}
                </button>
              ))}
            </div>
            <ul className="cmap__results">
              {results.map((p) => (
                <li key={p.id}>
                  <button className={p.id === selectedId ? 'is-active' : ''} onClick={() => select(p.id)}>
                    <i style={{ background: CATEGORY_META[p.category]?.color }} />
                    <span>
                      <b>{p.displayName}</b>
                      <small>
                        {CATEGORY_META[p.category]?.label ?? p.category}
                        {data.eventsByPlace.get(p.id)?.length ? ` · ${data.eventsByPlace.get(p.id).length} events` : ''}
                        {userMap ? ` · ${formatDistance(Math.hypot(p.point.e - userMap.e, p.point.n - userMap.n))}` : ''}
                      </small>
                    </span>
                  </button>
                </li>
              ))}
              {!results.length && <li className="cmap__empty">No matching places.</li>}
            </ul>
          </>
        )}
        {tab === 'events' && (
          <ul className="cmap__results">
            {eventResults.map((ev) => (
              <li key={ev.id}>
                <div className="cmap__event">
                  <b>{ev.name}</b>
                  <small>
                    {ev.category} · {ev.dateLabel ?? 'Date to be announced'}
                  </small>
                  <small>{ev.venueName ? `Venue: ${ev.venueName}` : 'Venue to be announced'}</small>
                  <div className="cmap__row">
                    {ev.placeId && (
                      <button className="cmap__link" onClick={() => select(ev.placeId)}>
                        Show on map
                      </button>
                    )}
                    {ev.registrationUrl && (
                      <a className="cmap__link" href={ev.registrationUrl} target="_blank" rel="noopener noreferrer">
                        Register ↗
                      </a>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="cmap__pins">
          {!flat && (
          <label className="cmap__check">
            <input
              type="checkbox"
              checked={detailed}
              onChange={() => {
                setDetailed((d) => !d)
                setModelStatus({ state: 'idle', progress: 0, roles: new Set() })
              }}
            />
            Detailed 3D model {quality === 'low' && detailed ? '(trees and benches off on this device)' : ''}
          </label>
          )}
          <span>Show on map:</span>
          {[...DEFAULT_PINS, 'washroom', 'water', 'parking'].map((c) => (
            <label key={c} className="cmap__check">
              <input
                type="checkbox"
                checked={pins.has(c)}
                onChange={() =>
                  setPins((p) => {
                    const n = new Set(p)
                    if (n.has(c)) n.delete(c)
                    else n.add(c)
                    return n
                  })
                }
              />
              {CATEGORY_META[c].label}
            </label>
          ))}
        </div>
      </aside>

      {selected && (
        <DetailsPanel
          place={selected}
          events={data.eventsByPlace.get(selected.id) ?? []}
          building={selected.buildingId ? placesById.get(selected.buildingId) : null}
          userMap={userMap}
          onClose={() => setSelectedId(null)}
          onNavigate={() => startNavTo(selected)}
          onFocus={() => select(selected.id)}
        />
      )}

      {nav.phase !== 'idle' && (
        <NavPanel
          nav={nav}
          gps={gps}
          places={modelData?.buildings.filter((b) => b.name) ?? []}
          onEnableGps={() => setShowGpsIntro(true)}
          onStartFollow={() => {
            nav.start()
            setMode('follow')
            if (userModel) rigRef.current?.flyTo(userModel, 200, 0.95)
          }}
        />
      )}

      {gps.status !== 'idle' && <GpsPanel gps={gps} outside={outside} onRetry={() => setShowGpsIntro(true)} calibration={data?.transform.calibrationStatus} />}

      {landmarks.length > 0 && !selected && nav.phase === 'idle' && (
        <section className="cmap__rail" aria-label="Discover landmarks">
          <div className="cmap__rail-head">
            <b>Discover IITH</b>
            <button className={`cmap__link${touring ? ' is-on' : ''}`} onClick={() => setTouring((t) => !t)} aria-pressed={touring}>
              {touring ? '■ Stop tour' : '▶ Guided tour'}
            </button>
          </div>
          <div className="cmap__rail-list">
            {landmarks.map((l, i) => (
              <button
                key={l.name}
                className="cmap__card"
                title={l.tag}
                onClick={() => {
                  setTouring(false)
                  flyToLandmark(l, i)
                }}
              >
                <span className="cmap__num">{String(i + 1).padStart(2, '0')}</span>
                <b>{l.label}</b>
                <small>{l.tag}</small>
              </button>
            ))}
          </div>
        </section>
      )}

      {(flat || !fastGpu) && data && (
        <p className="cmap__flatnote" role="status">
          {flat ? (
            <>
              <span>{fastGpu ? 'Flat map: the 3D map could not be shown.' : 'Flat map: this device cannot draw the 3D map smoothly.'}</span>
              {webgl && !fastGpu && (
                <button type="button" onClick={() => setFlat(false)}>
                  Try the 3D map anyway
                </button>
              )}
            </>
          ) : (
            <>
              <span>3D map on a device without graphics acceleration: it may be slow.</span>
              <button type="button" onClick={() => setFlat(true)}>
                Back to the flat map
              </button>
            </>
          )}
        </p>
      )}

      <nav className="cmap__controls" aria-label="Map controls">
        <button onClick={() => rigRef.current?.zoom(0.6)} aria-label="Zoom in">
          ＋
        </button>
        <button onClick={() => rigRef.current?.zoom(1.6)} aria-label="Zoom out">
          －
        </button>
        <button onClick={() => rigRef.current?.reset()} aria-label="Reset camera">
          ⟲
        </button>
        <button onClick={() => rigRef.current?.setView('aerial')}>Aerial</button>
        <button onClick={() => rigRef.current?.setView('ground')}>Ground</button>
        <button onClick={recenter} disabled={!userModel} aria-label="Recenter on my location">
          ◎
        </button>
        <button onClick={toggleMode} disabled={!userModel} className={mode === 'follow' ? 'is-active' : ''} aria-pressed={mode === 'follow'}>
          {mode === 'follow' ? 'Following' : 'Follow me'}
        </button>
      </nav>

      <footer className="cmap__attrib">
        <button onClick={() => setShowInfo(true)}>© OpenStreetMap contributors (ODbL) · Unverified positions · About</button>
      </footer>

      {showGpsIntro && (
        <div className="cmap__modal" role="dialog" aria-modal="true" aria-labelledby="cmap-gps-title">
          <div className="cmap__modal-card">
            <h3 id="cmap-gps-title">Show your location on the campus map?</h3>
            <p>
              Your browser will ask for permission to share your location. It is used only on this device to place you on the map and guide you while walking. It is not stored or
              sent to our servers.
            </p>
            <p className="cmap__muted">GPS works best outdoors. Inside buildings it can be off by tens of metres.</p>
            {gps.permission === 'denied' && <p className="cmap__warn">Location is blocked for this site. Allow it in your browser&apos;s site settings, then try again.</p>}
            <div className="cmap__row">
              <button className="btn btn--ghost cmap__btn" onClick={() => setShowGpsIntro(false)}>
                Not now
              </button>
              <button className="btn cmap__btn" onClick={enableGps}>
                Allow location
              </button>
            </div>
          </div>
        </div>
      )}

      {showInfo && data && <InfoModal data={data} onClose={() => setShowInfo(false)} />}
    </section>
  )
}

/* ====================================================================== */

function DetailsPanel({ place, events, building, userMap, onClose, onNavigate, onFocus }) {
  const meta = CATEGORY_META[place.category]
  const dist = userMap ? Math.hypot(place.point.e - userMap.e, place.point.n - userMap.n) : null
  const geo = place.centroidGeo ?? place.positionGeo
  return (
    <section className="cmap__panel cmap__details" aria-label={`${place.displayName} details`}>
      <button className="cmap__x" onClick={onClose} aria-label="Close details">
        ✕
      </button>
      <span className="cmap__badge" style={{ '--c': meta?.color }}>
        {meta?.label ?? place.category}
      </span>
      <h2>{place.displayName}</h2>
      {place.altName && <p className="cmap__muted">Also known as {place.altName}</p>}
      {place.description && <p>{place.description}</p>}
      <dl className="cmap__facts">
        {dist !== null && (
          <>
            <dt>Distance</dt>
            <dd>{formatDistance(dist)} straight-line</dd>
          </>
        )}
        {place.kind === 'building' && (
          <>
            <dt>Height</dt>
            <dd>
              {place.levels ? `${place.levels} floors` : 'Unknown'}
              {place.heightSource === 'placeholder' && <small> · 3D height is a placeholder</small>}
              {place.heightSource === 'estimated_from_levels' && <small> · 3D height estimated from floors</small>}
            </dd>
          </>
        )}
        {building && (
          <>
            <dt>Inside</dt>
            <dd>{building.displayName}</dd>
          </>
        )}
        {place.openingHours && (
          <>
            <dt>Hours</dt>
            <dd>{place.openingHours}</dd>
          </>
        )}
        {geo && (
          <>
            <dt>Location</dt>
            <dd>
              {geo[0].toFixed(5)}, {geo[1].toFixed(5)}
            </dd>
          </>
        )}
      </dl>
      {place.website && (
        <p>
          <a className="cmap__link" href={place.website} target="_blank" rel="noopener noreferrer">
            Website ↗
          </a>
        </p>
      )}
      {events.length > 0 && (
        <div className="cmap__venue-events">
          <h3>Events here</h3>
          {events.map((ev) => (
            <div key={ev.id} className="cmap__event">
              <b>{ev.name}</b>
              <small>{ev.dateLabel ?? 'Date to be announced'}</small>
            </div>
          ))}
        </div>
      )}
      <div className="cmap__row">
        <button className="btn cmap__btn" onClick={onNavigate}>
          Navigate here
        </button>
        <button className="btn btn--ghost cmap__btn" onClick={onFocus}>
          Focus
        </button>
      </div>
      <p className="cmap__source">
        Source:{' '}
        <a href={place.source?.url} target="_blank" rel="noopener noreferrer">
          OpenStreetMap
        </a>{' '}
        · {place.verification ?? 'unverified'}
      </p>
    </section>
  )
}

function NavPanel({ nav, gps, places, onEnableGps, onStartFollow }) {
  const { route, progress, phase, dest, error } = nav
  const usingGps = nav.usingGps
  return (
    <section className="cmap__panel cmap__nav" aria-live="polite">
      <div className="cmap__nav-head">
        <div>
          <small>{phase === 'active' ? 'Navigating to' : phase === 'arrived' ? 'Arrived at' : 'Route to'}</small>
          <b>{dest?.displayName}</b>
        </div>
        <button className="cmap__x" onClick={nav.stop} aria-label="Stop navigation">
          ✕
        </button>
      </div>

      {phase === 'arrived' && <p className="cmap__ok">You have arrived. GPS accuracy is ±{Math.round(gps.position?.accuracy ?? 0)} m.</p>}
      {error && <p className="cmap__warn">{error}</p>}

      {!route && !error && usingGps && !gps.position && (
        <div>
          <p>Enable your location to get a walking route from where you are, or pick a start point.</p>
          <div className="cmap__row">
            {!gps.isTracking && (
              <button className="cmap__link" onClick={onEnableGps}>
                Enable location
              </button>
            )}
            {gps.isTracking && <span className="cmap__muted">Waiting for GPS…</span>}
          </div>
        </div>
      )}

      {(!usingGps || (!gps.position && phase === 'preview')) && (
        <label className="cmap__start">
          Start from
          <select value={nav.startPlace?.id ?? ''} onChange={(e) => nav.chooseStartPlace(places.find((p) => p.id === e.target.value) ?? null)}>
            <option value="">{gps.position ? 'My location (GPS)' : 'Choose a building…'}</option>
            {places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.displayName}
              </option>
            ))}
          </select>
        </label>
      )}

      {route && phase !== 'arrived' && (
        <>
          <div className="cmap__stats">
            <div>
              <b>{formatDistance(progress ? progress.remaining : route.totalLength)}</b>
              <small>{progress ? 'remaining' : 'walk'}</small>
            </div>
            <div>
              <b>{formatWalkTime(progress ? progress.remaining : route.totalLength)}</b>
              <small>est. time</small>
            </div>
          </div>
          {phase === 'active' && progress && (
            <div className="cmap__instruction">
              {progress.next.action === 'arrive' ? (
                <b>Destination ahead · {formatDistance(progress.remaining)}</b>
              ) : (
                <b>
                  In {formatDistance(progress.distanceToNext)}: {phraseFor(progress.next.action)}
                </b>
              )}
              {progress.state === 'unknown' && <small>GPS too imprecise to check if you are on route (±{Math.round(gps.position.accuracy)} m)</small>}
              {progress.state === 'off' && <small>You seem to be away from the route…</small>}
              {nav.rerouteCount > 0 && <small>Route recalculated {nav.rerouteCount}×</small>}
            </div>
          )}
          {phase === 'preview' && (
            <ol className="cmap__steps">
              {route.steps.slice(0, 6).map((s, i) => (
                <li key={i}>
                  {phraseFor(s.action)} <small>at {formatDistance(s.distanceFromStart)}</small>
                </li>
              ))}
            </ol>
          )}
          {phase === 'preview' && usingGps && gps.position && (
            <button className="btn cmap__btn cmap__block" onClick={onStartFollow}>
              Start navigation
            </button>
          )}
          {phase === 'preview' && usingGps && !gps.position && (
            <div className="cmap__row">
              <span className="cmap__muted">Location is off · live guidance paused.</span>
              <button className="cmap__link" onClick={onEnableGps}>
                Enable location
              </button>
            </div>
          )}
          {phase === 'preview' && !usingGps && <p className="cmap__muted">Route preview from {nav.startPlace?.displayName}. Live guidance needs your GPS location.</p>}
          <p className="cmap__source">Prototype routing over OpenStreetMap paths, not verified on the ground. Faint segments connect to the nearest mapped path and are not mapped walkways.</p>
        </>
      )}
    </section>
  )
}

function GpsPanel({ gps, outside, onRetry, calibration }) {
  const p = gps.position
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const age = p ? Math.max(0, Math.round((now - p.timestamp) / 1000)) : null
  return (
    <section className={`cmap__panel cmap__gps s-${gps.status}`} aria-live="polite">
      <div className="cmap__gps-head">
        <i />
        <b>{GPS_LABEL[gps.status] ?? gps.status}</b>
        {p && <span>±{Math.round(p.accuracy)} m</span>}
      </div>
      {p && (
        <dl className="cmap__facts">
          <dt>Lat, Lon</dt>
          <dd>
            {p.raw.lat.toFixed(6)}, {p.raw.lon.toFixed(6)}
          </dd>
          <dt>Updated</dt>
          <dd>{age}s ago</dd>
        </dl>
      )}
      {p?.quality === 'poor' && <p className="cmap__warn">Low accuracy: your true position may be anywhere inside the shaded circle.</p>}
      {outside && <p className="cmap__warn">You appear to be outside campus ({formatDistance(outside)} from the boundary).</p>}
      {gps.status === 'denied' && (
        <p>
          Location permission was denied. Enable it in browser settings, then{' '}
          <button className="cmap__link" onClick={onRetry}>
            try again
          </button>
          .
        </p>
      )}
      {gps.status === 'insecure' && <p>Location needs a secure (HTTPS) connection.</p>}
      {gps.status === 'unsupported' && <p>This browser does not support location.</p>}
      {(gps.status === 'unavailable' || gps.status === 'timeout') && (
        <p>
          No GPS fix yet. Move outdoors with a clear view of the sky.{' '}
          <button className="cmap__link" onClick={onRetry}>
            Retry
          </button>
        </p>
      )}
      {calibration === 'uncalibrated' && p && <small className="cmap__muted">Map alignment not field-calibrated; expect a few metres of offset.</small>}
    </section>
  )
}

function InfoModal({ data, onClose }) {
  const q = data.quality?.summary
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="cmap__modal" role="dialog" aria-modal="true" aria-labelledby="cmap-info-title" onClick={onClose}>
      <div className="cmap__modal-card" onClick={(e) => e.stopPropagation()}>
        <h3 id="cmap-info-title">About this map</h3>
        <p>
          Buildings, paths and facilities come from{' '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
            OpenStreetMap
          </a>{' '}
          (ODbL, © OpenStreetMap contributors). They have not been verified on the ground, so positions may be off by a few metres and some paths or buildings may be missing.
        </p>
        {q && (
          <ul>
            <li>
              {q.buildings} buildings ({q.namedBuildings} named); {q.heightPlaceholder} use placeholder heights
            </li>
            <li>
              {q.facilities} facilities, {q.areas} grounds/areas
            </li>
            <li>
              {q.pedestrianEdgeKm} km of mapped walkable paths/roads in {q.networkComponents} pieces
            </li>
          </ul>
        )}
        <p>
          The detailed 3D model was built in Blender on the same OpenStreetMap footprints. Landmarks (Department of Chemical Engineering, Department of Civil Engineering, the Lecture Hall Complex,
          SNCC and the OAT) were modelled from photographs; other buildings follow the campus&apos; real architectural styles. Floor counts come from OpenStreetMap where mapped and
          are otherwise estimated; trees, lamps and the fest decorations are illustrative.
        </p>
        <p>
          Surface textures:{' '}
          <a href="https://polyhaven.com" target="_blank" rel="noopener noreferrer">
            Poly Haven
          </a>{' '}
          (CC0). Event venues are shown only once the organisers publish them.
        </p>
        <button className="btn btn--ghost cmap__btn" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  )
}
