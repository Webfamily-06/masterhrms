import type * as GeoJSON from "geojson";

export const DEFAULT_INDIA_CENTER: [number, number] = [78.9629, 20.5937];
export const DEFAULT_INDIA_ZOOM = 4.5;
const EARTH_RADIUS_METERS = 6378137;

export function parseFiniteCoordinate(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = typeof value === "number" ? value : Number(String(value).trim());
  return Number.isFinite(num) ? num : null;
}

export function isValidLatLng(lat: number | null, lng: number | null): boolean {
  if (lat === null || lng === null) return false;
  return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

export function clampGeofenceRadius(value: unknown, fallback = 500): number {
  const num = parseFiniteCoordinate(value);
  if (num === null) return fallback;
  return Math.min(50000, Math.max(50, Math.round(num)));
}

export function zoomForRadiusMeters(radiusMeters: number): number {
  if (radiusMeters <= 150) return 16.5;
  if (radiusMeters <= 400) return 15.5;
  if (radiusMeters <= 1000) return 14.5;
  if (radiusMeters <= 2500) return 13.2;
  if (radiusMeters <= 6000) return 12;
  if (radiusMeters <= 15000) return 10.8;
  return 9.5;
}

export function buildGeodesicCircleRing(
  lng: number,
  lat: number,
  radiusMeters: number,
  steps = 64,
): [number, number][] {
  const clampedRadius = clampGeofenceRadius(radiusMeters);
  const latRad = (lat * Math.PI) / 180;
  const dLat = (clampedRadius / EARTH_RADIUS_METERS) * (180 / Math.PI);
  const dLng = dLat / Math.max(Math.cos(latRad), 0.0001);
  const ring: [number, number][] = [];

  for (let i = 0; i <= steps; i += 1) {
    const theta = (i / steps) * 2 * Math.PI;
    ring.push([lng + dLng * Math.cos(theta), lat + dLat * Math.sin(theta)]);
  }
  // Ensure exact GeoJSON ring closure
  if (ring.length > 1) {
    ring[ring.length - 1] = [ring[0][0], ring[0][1]];
  }
  return ring;
}

export function buildGeofenceCollection(
  circles: Array<{ id: string; name?: string; lng: number; lat: number; radiusMeters: number }>,
): GeoJSON.FeatureCollection<GeoJSON.Polygon> {
  return {
    type: "FeatureCollection",
    features: circles.map((c) => ({
      type: "Feature",
      id: c.id,
      properties: {
        id: c.id,
        name: c.name ?? "Branch Geofence",
        radiusMeters: clampGeofenceRadius(c.radiusMeters),
      },
      geometry: {
        type: "Polygon",
        coordinates: [buildGeodesicCircleRing(c.lng, c.lat, c.radiusMeters)],
      },
    })),
  };
}
