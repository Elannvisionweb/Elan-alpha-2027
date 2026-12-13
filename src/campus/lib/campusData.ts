// @ts-nocheck — ported untyped from the ELAN beta campus map (JS); see src/campus/README.md
/**
 * Campus data provider (ported from the ELAN beta campus map). Loads the processed OpenStreetMap datasets
 * from public/campus-data. Every record is validated; invalid ones are dropped and reported, never guessed.
 * Events come from this site's own competitions list (src/data/pages/competitions.ts); venues and times
 * come only from event-venues.json assignments, which the organisers have not published yet.
 */
import { competitionCategories, competitions } from '../../data/pages/competitions'
import { createCampusTransform } from './transform'

const BASE = '/campus-data'

async function getJson(name: string) {
  const res = await fetch(`${BASE}/${name}`)
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`)
  return res.json()
}

const isPt = (p: unknown) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)

const CATEGORY_FALLBACK: Record<string, string> = {
  parking: 'Parking area',
  sports: 'Sports ground',
  green: 'Green space',
  venue: 'Venue',
}

export interface CampusEvent {
  id: string
  name: string
  category: string
  venueId: string | null
  dateLabel: string | null
  registrationUrl: string | null
  status: string
  placeId: string | null
  venueName: string | null
}

function buildEvents(venueData: { assignments?: Record<string, { venueId?: string; status?: string; startTime?: string }> }) {
  const assignments = venueData?.assignments ?? {}
  return competitions.map((c) => {
    const id = `ev-${c.id}`
    const a = assignments[id] ?? {}
    return {
      id,
      name: c.title,
      category: competitionCategories.find((k) => k.id === c.category)?.label ?? c.category,
      venueId: a.venueId ?? null,
      dateLabel: a.startTime ? new Date(a.startTime).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : null,
      registrationUrl: c.registerUrl || null,
      status: a.status ?? 'scheduled',
    }
  })
}

export async function loadCampusData() {
  const [settings, boundary, buildingsF, areasF, facilitiesF, roadsF, network, venues, quality] = await Promise.all([
    getJson('campus-map-settings.json'),
    getJson('campus-boundary.json'),
    getJson('buildings.json'),
    getJson('areas.json'),
    getJson('facilities.json'),
    getJson('roads.json'),
    getJson('pedestrian-network.json'),
    getJson('event-venues.json').catch(() => ({ venues: [], assignments: {} })),
    getJson('data-quality-report.json').catch(() => null),
  ])

  const transform = createCampusTransform(settings)
  const issues: string[] = []
  const toPt = ([e, n]: [number, number]) => ({ e, n })

  const buildings = buildingsF.buildings
    .filter((b) => {
      const ok = b.isActive !== false && isPt(b.centroid) && b.footprint?.length >= 3 && b.footprint.every(isPt)
      if (!ok) issues.push(`building ${b.id}: missing/invalid geometry`)
      return ok
    })
    .map((b) => ({
      ...b,
      kind: 'building',
      point: toPt(b.centroid),
      footprint: b.footprint.map(toPt),
      displayName: b.name ?? `Unnamed building (${b.category})`,
    }))

  const areas = areasF.areas
    .filter((a) => isPt(a.centroid) && a.footprint?.length >= 3)
    .map((a) => ({
      ...a,
      kind: 'area',
      point: toPt(a.centroid),
      footprint: a.footprint.map(toPt),
      displayName: a.name ?? CATEGORY_FALLBACK[a.category] ?? 'Area',
    }))

  const facilities = facilitiesF.facilities
    .filter((f) => {
      const ok = isPt(f.position)
      if (!ok) issues.push(`facility ${f.id}: missing coordinates`)
      return ok
    })
    .map((f) => {
      const point = toPt(f.position)
      let displayName = f.name ?? 'Facility'
      if (f.genericName || !f.name) {
        // give unnamed OSM points context: "Washroom · near Academic Block A"
        let best = null
        for (const b of buildings) {
          if (!b.name) continue
          const d = Math.hypot(b.point.e - point.e, b.point.n - point.n)
          if (!best || d < best.d) best = { b, d }
        }
        if (best && best.d < 250) displayName = `${displayName} · ${f.buildingId === best.b.id ? 'in' : 'near'} ${best.b.name}`
      }
      return { ...f, kind: 'facility', point, displayName }
    })

  const placesById = new Map()
  for (const p of [...buildings, ...areas, ...facilities]) placesById.set(p.id, p)

  const venueList = (venues.venues ?? []).map((v) => {
    const place = placesById.get(v.buildingId) ?? placesById.get(v.areaId) ?? null
    if (!place) issues.push(`venue ${v.id}: references unknown place`)
    return { ...v, placeId: place?.id ?? null }
  })
  const venueById = new Map(venueList.map((v) => [v.id, v]))

  const events: CampusEvent[] = buildEvents(venues).map((ev) => {
    const venue = ev.venueId ? venueById.get(ev.venueId) : null
    return { ...ev, placeId: venue?.placeId ?? null, venueName: venue?.name ?? null }
  })
  const eventsByPlace = new Map<string, CampusEvent[]>()
  for (const ev of events) {
    if (!ev.placeId) continue
    if (!eventsByPlace.has(ev.placeId)) eventsByPlace.set(ev.placeId, [])
    eventsByPlace.get(ev.placeId)!.push(ev)
  }
  const venuePlaceIds = new Set(venueList.map((v) => v.placeId).filter(Boolean))

  return {
    settings,
    transform,
    boundary: boundary.polygon.map(toPt),
    buildings,
    areas,
    facilities,
    roads: roadsF.roads.filter((r) => r.points?.length >= 2 && r.points.every(isPt)),
    network,
    placesById,
    venues: venueList,
    venuePlaceIds,
    events,
    eventsByPlace,
    quality,
    issues,
  }
}

export type CampusData = Awaited<ReturnType<typeof loadCampusData>>
