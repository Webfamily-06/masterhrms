import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildGeodesicCircleRing,
  buildGeofenceCollection,
  clampGeofenceRadius,
  isValidLatLng,
  parseFiniteCoordinate,
  zoomForRadiusMeters,
} from "@/components/maps/geo-utils";

const CMS_ROOT = path.resolve(__dirname, "../..");

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

describe("mapcn geo-utils & MasterHRMS integration contracts", () => {
  it("parses and validates latitude/longitude safely", () => {
    expect(parseFiniteCoordinate("12.9716")).toBe(12.9716);
    expect(parseFiniteCoordinate("")).toBeNull();
    expect(parseFiniteCoordinate(null)).toBeNull();
    expect(parseFiniteCoordinate("not-a-coord")).toBeNull();
    expect(parseFiniteCoordinate(Infinity)).toBeNull();

    expect(isValidLatLng(12.9716, 77.5946)).toBe(true);
    expect(isValidLatLng(-90, 180)).toBe(true);
    expect(isValidLatLng(91, 77.5946)).toBe(false);
    expect(isValidLatLng(12.9716, -181)).toBe(false);
    expect(isValidLatLng(12.9716, null)).toBe(false);
  });

  it("clamps geofence radius to [50, 50000] meters and selects sensible zoom", () => {
    expect(clampGeofenceRadius(undefined)).toBe(500);
    expect(clampGeofenceRadius(10)).toBe(50);
    expect(clampGeofenceRadius(120000)).toBe(50000);
    expect(clampGeofenceRadius("750")).toBe(750);

    expect(zoomForRadiusMeters(100)).toBeGreaterThan(zoomForRadiusMeters(5000));
  });

  it("generates a closed geodesic GeoJSON polygon ring in [lng, lat] order matching meter radius", () => {
    const lat = 12.9716;
    const lng = 77.5946;
    const radius = 500;
    const ring = buildGeodesicCircleRing(lng, lat, radius, 64);

    expect(ring).toHaveLength(65);
    expect(ring[0]).toEqual(ring[ring.length - 1]);

    // Check East (index 0) and North (index 16) cardinal points match ~500m radius
    const [eastLng, eastLat] = ring[0];
    const [northLng, northLat] = ring[16];
    expect(haversineMeters(lat, lng, eastLat, eastLng)).toBeCloseTo(radius, -1);
    expect(haversineMeters(lat, lng, northLat, northLng)).toBeCloseTo(radius, -1);

    const fc = buildGeofenceCollection([{ id: "b1", name: "HQ", lng, lat, radiusMeters: radius }]);
    expect(fc.type).toBe("FeatureCollection");
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0].geometry.type).toBe("Polygon");
    expect(fc.features[0].properties?.radiusMeters).toBe(500);
  });

  it("verifies mapcn UI component theme hooks, 44px controls, CSS resets, and 3 HR page integrations", () => {
    const mapUi = fs.readFileSync(path.join(CMS_ROOT, "src/components/ui/map.tsx"), "utf8");
    expect(mapUi).toContain("data-theme-mode");
    expect(mapUi).toContain('window.addEventListener("theme-change"');
    expect(mapUi).toContain("size-11");

    const globalsCss = fs.readFileSync(path.join(CMS_ROOT, "src/app/globals.css"), "utf8");
    expect(globalsCss).toContain(".maplibregl-popup-content");
    expect(globalsCss).toContain(".maplibregl-ctrl-attrib");

    const componentsJson = JSON.parse(fs.readFileSync(path.join(CMS_ROOT, "components.json"), "utf8"));
    expect(componentsJson.registries?.["@mapcn"]).toBe("https://mapcn.dev/r/{name}.json");

    const branchesPage = fs.readFileSync(
      path.join(CMS_ROOT, "src/app/(workspace)/hr/organization/branches/page.tsx"),
      "utf8",
    );
    expect(branchesPage).toContain("BranchGeofenceMapPicker");

    const fieldPage = fs.readFileSync(
      path.join(CMS_ROOT, "src/app/(workspace)/hr/field/monitoring/page.tsx"),
      "utf8",
    );
    expect(fieldPage).toContain("FieldLiveMap");
    expect(fieldPage).toContain("FieldRouteMap");

    const smartPage = fs.readFileSync(
      path.join(CMS_ROOT, "src/app/(workspace)/hr/attendance/smart/page.tsx"),
      "utf8",
    );
    expect(smartPage).toContain("SmartAttendanceGeoMap");
  });
});
