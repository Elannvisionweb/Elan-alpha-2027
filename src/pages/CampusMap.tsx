import CampusMapApp from '../campus/CampusMapApp'

/**
 * /campus-map: the 3D map of IIT Hyderabad (ported from the ELAN beta, fest-night look only).
 * The page is its own lazy chunk (see routes.ts); its three.js scene is a further lazy chunk with its own
 * canvas, created when the page opens and disposed when it is left. Code and notes: src/campus/.
 */
export default function CampusMap() {
  return <CampusMapApp />
}
