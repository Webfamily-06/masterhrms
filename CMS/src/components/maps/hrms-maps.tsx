"use client";

import React, { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Map,
  MapControls,
  MapGeoJSON,
  MapMarker,
  MapRoute,
  MarkerContent,
  MarkerPopup,
  MarkerTooltip,
  RouteMarker,
  useMap,
} from "@/components/ui/map";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  DEFAULT_INDIA_CENTER,
  DEFAULT_INDIA_ZOOM,
  parseFiniteCoordinate,
  isValidLatLng,
  clampGeofenceRadius,
  zoomForRadiusMeters,
  buildGeodesicCircleRing,
  buildGeofenceCollection,
} from "./geo-utils";
import {
  Building2,
  Crosshair,
  MapPin,
  Navigation,
  RotateCcw,
  ShieldAlert,
  CheckCircle2,
  Clock,
  Route as RouteIcon,
} from "lucide-react";

export {
  parseFiniteCoordinate,
  isValidLatLng,
  clampGeofenceRadius,
  zoomForRadiusMeters,
  buildGeodesicCircleRing,
  buildGeofenceCollection,
};

class MapErrorBoundary extends Component<
  { children: ReactNode; fallbackTitle?: string; fallbackDescription?: string; heightClassName?: string },
  { hasError: boolean }
> {
  constructor(props: {
    children: ReactNode;
    fallbackTitle?: string;
    fallbackDescription?: string;
    heightClassName?: string;
  }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className={cn(
            "flex flex-col items-center justify-center rounded-xl border border-border bg-muted/30 p-6 text-center",
            this.props.heightClassName ?? "h-64",
          )}
        >
          <MapPin className="h-6 w-6 text-muted-foreground mb-2" />
          <p className="text-sm font-semibold text-foreground">
            {this.props.fallbackTitle ?? "Interactive map preview unavailable"}
          </p>
          <p className="text-xs text-muted-foreground mt-1 max-w-sm">
            {this.props.fallbackDescription ??
              "WebGL2 rendering is disabled in this browser environment. Coordinate inputs and tabular location records remain fully operational."}
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

function MapClickListener({
  enabled,
  onPick,
}: {
  enabled: boolean;
  onPick: (coords: { lat: number; lng: number }) => void;
}) {
  const { map, isLoaded } = useMap();
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  useEffect(() => {
    if (!map || !isLoaded || !enabled) return;

    const canvas = map.getCanvas();
    const prevCursor = canvas.style.cursor;
    canvas.style.cursor = "crosshair";

    const handleClick = (e: { lngLat: { lat: number; lng: number } }) => {
      onPickRef.current({ lat: e.lngLat.lat, lng: e.lngLat.lng });
    };

    map.on("click", handleClick);
    return () => {
      map.off("click", handleClick);
      canvas.style.cursor = prevCursor;
    };
  }, [map, isLoaded, enabled]);

  return null;
}

function MapFlyToCoords({
  lng,
  lat,
  radiusMeters,
}: {
  lng: number | null;
  lat: number | null;
  radiusMeters: number;
}) {
  const { map, isLoaded } = useMap();
  const lastKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!map || !isLoaded || !isValidLatLng(lat, lng)) return;
    const key = `${lat!.toFixed(5)},${lng!.toFixed(5)},${radiusMeters}`;
    if (lastKeyRef.current === key) return;
    lastKeyRef.current = key;

    map.flyTo({
      center: [lng!, lat!],
      zoom: zoomForRadiusMeters(radiusMeters),
      duration: 500,
    });
  }, [map, isLoaded, lng, lat, radiusMeters]);

  return null;
}

function MapAutoFitBounds({
  points,
  maxZoom = 15,
}: {
  points: [number, number][];
  maxZoom?: number;
}) {
  const { map, isLoaded } = useMap();
  const lastBoundsKeyRef = useRef<string>("");

  const boundsKey = useMemo(
    () =>
      points
        .map(([lng, lat]) => `${lng.toFixed(4)},${lat.toFixed(4)}`)
        .sort()
        .join("|"),
    [points],
  );

  useEffect(() => {
    if (!map || !isLoaded || points.length === 0) return;
    if (lastBoundsKeyRef.current === boundsKey) return;
    lastBoundsKeyRef.current = boundsKey;

    if (points.length === 1) {
      map.flyTo({ center: points[0], zoom: Math.min(maxZoom, 14), duration: 500 });
      return;
    }

    let minLng = Infinity;
    let maxLng = -Infinity;
    let minLat = Infinity;
    let maxLat = -Infinity;
    for (const [lng, lat] of points) {
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }

    if (Math.abs(maxLng - minLng) < 0.0005 && Math.abs(maxLat - minLat) < 0.0005) {
      map.flyTo({ center: [minLng, minLat], zoom: Math.min(maxZoom, 14.5), duration: 500 });
      return;
    }

    map.fitBounds(
      [
        [minLng, minLat],
        [maxLng, maxLat],
      ],
      { padding: 56, maxZoom, duration: 500 },
    );
  }, [map, isLoaded, points, boundsKey, maxZoom]);

  return null;
}

function formatMapTimestamp(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// =========================================================================
// 1. BRANCH GEOFENCE MAP PICKER (CREATE / EDIT / VIEW)
// =========================================================================

export interface BranchGeofenceMapPickerProps {
  latitude?: number | string | null;
  longitude?: number | string | null;
  geofenceRadius?: number | string | null;
  branchName?: string;
  readOnly?: boolean;
  heightClassName?: string;
  onCoordinatesChange?: (coords: { latitude: string; longitude: string }) => void;
}

export function BranchGeofenceMapPicker({
  latitude,
  longitude,
  geofenceRadius,
  branchName,
  readOnly = false,
  heightClassName = "h-64",
  onCoordinatesChange,
}: BranchGeofenceMapPickerProps) {
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const parsedLat = parseFiniteCoordinate(latitude);
  const parsedLng = parseFiniteCoordinate(longitude);
  const hasPin = isValidLatLng(parsedLat, parsedLng);
  const radiusMeters = clampGeofenceRadius(geofenceRadius, 500);

  const circleGeoJson = useMemo(() => {
    if (!hasPin) return null;
    return buildGeofenceCollection([
      {
        id: "branch-geofence",
        name: branchName || "Branch Geofence",
        lng: parsedLng!,
        lat: parsedLat!,
        radiusMeters,
      },
    ]);
  }, [hasPin, branchName, parsedLng, parsedLat, radiusMeters]);

  const emitCoords = (lat: number, lng: number) => {
    setGeoError(null);
    onCoordinatesChange?.({
      latitude: lat.toFixed(6),
      longitude: lng.toFixed(6),
    });
  };

  const handleUseCurrentLocation = () => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGeoError("Browser geolocation is not available on this device.");
      return;
    }
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        emitCoords(pos.coords.latitude, pos.coords.longitude);
        setLocating(false);
      },
      (err) => {
        setGeoError(err.message || "Unable to retrieve current location.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const initialCenter: [number, number] = hasPin
    ? [parsedLng!, parsedLat!]
    : DEFAULT_INDIA_CENTER;
  const initialZoom = hasPin ? zoomForRadiusMeters(radiusMeters) : DEFAULT_INDIA_ZOOM;

  return (
    <div className="space-y-2.5">
      <div
        className={cn(
          "relative w-full overflow-hidden rounded-xl border border-border bg-muted/20",
          heightClassName,
        )}
      >
        <MapErrorBoundary heightClassName={heightClassName}>
          <Map center={initialCenter} zoom={initialZoom}>
            <MapControls
              position="top-right"
              showZoom
              showLocate={!readOnly}
              onLocate={(coords) => emitCoords(coords.latitude, coords.longitude)}
            />
            <MapClickListener
              enabled={!readOnly}
              onPick={({ lat, lng }) => emitCoords(lat, lng)}
            />
            <MapFlyToCoords
              lng={hasPin ? parsedLng : null}
              lat={hasPin ? parsedLat : null}
              radiusMeters={radiusMeters}
            />

            {circleGeoJson && (
              <MapGeoJSON
                id="branch-geofence-circle"
                data={circleGeoJson}
                fillPaint={{ "fill-color": "#4f46e5", "fill-opacity": 0.16 }}
                linePaint={{ "line-color": "#4f46e5", "line-width": 2, "line-opacity": 0.9 }}
              />
            )}

            {hasPin && (
              <MapMarker
                longitude={parsedLng!}
                latitude={parsedLat!}
                draggable={!readOnly}
                onDragEnd={({ lat, lng }) => emitCoords(lat, lng)}
              >
                <MarkerContent>
                  <div
                    className={cn(
                      "flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-indigo-600 text-white shadow-md",
                      !readOnly && "cursor-grab active:cursor-grabbing",
                    )}
                    title={readOnly ? branchName || "Branch location" : "Drag to reposition branch pin"}
                  >
                    <Building2 className="h-4 w-4" />
                  </div>
                </MarkerContent>
                <MarkerTooltip>
                  {branchName || "Branch Pin"} · {radiusMeters}m geofence
                </MarkerTooltip>
              </MapMarker>
            )}
          </Map>
        </MapErrorBoundary>
      </div>

      {!readOnly && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-muted-foreground">
            {hasPin ? (
              <span className="font-mono text-foreground font-medium">
                {parsedLat!.toFixed(6)}, {parsedLng!.toFixed(6)} · {radiusMeters} m radius
              </span>
            ) : (
              <span>Click anywhere on the map or use your device GPS to drop a branch pin.</span>
            )}
            {geoError && <p className="text-rose-600 dark:text-rose-400 mt-0.5">{geoError}</p>}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleUseCurrentLocation}
              disabled={locating}
              className="min-h-11 px-3 text-xs font-medium gap-1.5"
            >
              <Crosshair className="h-4 w-4" />
              {locating ? "Locating..." : "Use My Location"}
            </Button>
            {hasPin && (
              <Button
                type="button"
                variant="outline"
                onClick={() => onCoordinatesChange?.({ latitude: "", longitude: "" })}
                className="min-h-11 px-3 text-xs font-medium gap-1.5"
              >
                <RotateCcw className="h-4 w-4" />
                Clear Pin
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// =========================================================================
// 2. FIELD WORKFORCE LIVE & ROUTE MAPS
// =========================================================================

export interface FieldLiveCard {
  employeeId: string;
  employeeCode?: string;
  name: string;
  department?: string;
  isOnline?: boolean;
  batteryLevel?: number | null;
  isGpsOn?: boolean;
  isWifiOn?: boolean;
  activityState?: string;
  latitude?: number | string | null;
  longitude?: number | string | null;
  address?: string | null;
  lastSeenAt?: string | null;
}

export function FieldLiveMap({
  cards,
  onSelectEmployeeRoute,
}: {
  cards: FieldLiveCard[];
  onSelectEmployeeRoute?: (employeeId: string) => void;
}) {
  const geoCards = useMemo(() => {
    return cards
      .map((card) => {
        const lat = parseFiniteCoordinate(card.latitude);
        const lng = parseFiniteCoordinate(card.longitude);
        if (!isValidLatLng(lat, lng)) return null;
        return { ...card, lat: lat!, lng: lng! };
      })
      .filter((x): x is FieldLiveCard & { lat: number; lng: number } => x !== null);
  }, [cards]);

  const points = useMemo<[number, number][]>(
    () => geoCards.map((c) => [c.lng, c.lat]),
    [geoCards],
  );

  return (
    <div className="rounded-xl border border-border/80 bg-card shadow-xs overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-border/70">
        <div className="flex items-center gap-2">
          <Navigation className="h-4 w-4 text-primary" />
          <span className="text-sm font-semibold text-foreground">Live Field Workforce Map</span>
          <Badge variant="soft" className="text-xs">
            {geoCards.length} / {cards.length} with GPS
          </Badge>
        </div>
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
            Online
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-500" />
            Idle
          </span>
        </div>
      </div>

      {geoCards.length === 0 ? (
        <div className="p-6 text-center text-sm text-muted-foreground">
          No active GPS coordinates reported yet. Field personnel pins will appear here automatically once mobile pings arrive.
        </div>
      ) : (
        <div className="h-80 w-full">
          <MapErrorBoundary heightClassName="h-80">
            <Map center={points[0] ?? DEFAULT_INDIA_CENTER} zoom={12}>
              <MapControls position="top-right" showZoom showFullscreen />
              <MapAutoFitBounds points={points} />

              {geoCards.map((c) => (
                <MapMarker key={c.employeeId} longitude={c.lng} latitude={c.lat}>
                  <MarkerContent>
                    <div
                      className={cn(
                        "flex h-8 w-8 items-center justify-center rounded-full border-2 border-white text-[11px] font-bold text-white shadow-md",
                        c.isOnline ? "bg-emerald-600" : "bg-slate-600",
                      )}
                      aria-label={`${c.name} location marker`}
                    >
                      {(c.name || "?").slice(0, 2).toUpperCase()}
                    </div>
                  </MarkerContent>
                  <MarkerTooltip>
                    {c.name} · {c.isOnline ? "Online" : "Idle"}
                  </MarkerTooltip>
                  <MarkerPopup closeButton className="max-w-72 pr-10">
                    <div className="space-y-2 text-xs">
                      <div>
                        <p className="font-semibold text-sm text-foreground">{c.name}</p>
                        <p className="text-muted-foreground">
                          {c.employeeCode || "—"} {c.department ? `· ${c.department}` : ""}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        <Badge variant={c.isOnline ? "success" : "soft"}>
                          {c.isOnline ? "Online" : "Idle"}
                        </Badge>
                        {c.batteryLevel !== null && c.batteryLevel !== undefined && (
                          <Badge variant="soft">{c.batteryLevel}% Battery</Badge>
                        )}
                        {c.activityState && <Badge variant="soft">{c.activityState}</Badge>}
                      </div>
                      <p className="text-muted-foreground break-words">
                        {c.address || `${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}`}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Last seen: {formatMapTimestamp(c.lastSeenAt)}
                      </p>
                      {onSelectEmployeeRoute && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="w-full min-h-11 text-xs font-medium mt-1"
                          onClick={() => onSelectEmployeeRoute(c.employeeId)}
                        >
                          View GPS Route
                        </Button>
                      )}
                    </div>
                  </MarkerPopup>
                </MapMarker>
              ))}
            </Map>
          </MapErrorBoundary>
        </div>
      )}
    </div>
  );
}

export interface FieldTimelinePoint {
  id: string;
  latitude?: number | string | null;
  longitude?: number | string | null;
  capturedAt?: string | null;
  address?: string | null;
  activityState?: string | null;
  batteryLevel?: number | null;
}

export function FieldRouteMap({ points }: { points: FieldTimelinePoint[] }) {
  const validPoints = useMemo(() => {
    const parsed = points
      .map((pt) => {
        const lat = parseFiniteCoordinate(pt.latitude);
        const lng = parseFiniteCoordinate(pt.longitude);
        if (!isValidLatLng(lat, lng)) return null;
        return { ...pt, lat: lat!, lng: lng! };
      })
      .filter((x): x is FieldTimelinePoint & { lat: number; lng: number } => x !== null);

    // Chronological order (oldest -> newest) so the route polyline draws start -> end accurately
    return parsed.sort((a, b) => {
      const ta = a.capturedAt ? new Date(a.capturedAt).getTime() : 0;
      const tb = b.capturedAt ? new Date(b.capturedAt).getTime() : 0;
      return ta - tb;
    });
  }, [points]);

  const coordinates = useMemo<[number, number][]>(
    () => validPoints.map((pt) => [pt.lng, pt.lat]),
    [validPoints],
  );

  // Sample intermediate waypoints if very large to keep DOM crisp
  const intermediatePoints = useMemo(() => {
    if (validPoints.length <= 2) return [];
    const middle = validPoints.slice(1, -1);
    if (middle.length <= 40) return middle;
    const step = Math.ceil(middle.length / 40);
    return middle.filter((_, idx) => idx % step === 0);
  }, [validPoints]);

  if (validPoints.length === 0) return null;

  const startPt = validPoints[0];
  const endPt = validPoints[validPoints.length - 1];

  return (
    <div className="border-t border-border/80">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-muted/30 border-b border-border/60 text-xs">
        <div className="flex items-center gap-2 font-medium text-foreground">
          <RouteIcon className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <span>GPS Breadcrumb Route ({validPoints.length} point{validPoints.length === 1 ? "" : "s"})</span>
        </div>
        <div className="flex items-center gap-3 text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
            Start ({formatMapTimestamp(startPt.capturedAt)})
          </span>
          {validPoints.length > 1 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" />
              Latest ({formatMapTimestamp(endPt.capturedAt)})
            </span>
          )}
        </div>
      </div>

      <div className="h-72 w-full">
        <MapErrorBoundary heightClassName="h-72">
          <Map center={coordinates[0] ?? DEFAULT_INDIA_CENTER} zoom={13}>
            <MapControls position="top-right" showZoom showFullscreen />
            <MapAutoFitBounds points={coordinates} />

            {coordinates.length >= 2 ? (
              <MapRoute
                id="field-ops-gps-route"
                coordinates={coordinates}
                color="#4f46e5"
                width={4}
                opacity={0.9}
              >
                <RouteMarker at="start">
                  <MarkerContent>
                    <div className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-emerald-600 text-[10px] font-bold text-white shadow-md">
                      S
                    </div>
                  </MarkerContent>
                  <MarkerPopup closeButton className="max-w-64 pr-10">
                    <div className="space-y-1 text-xs">
                      <p className="font-semibold text-foreground">Route Start</p>
                      <p className="text-muted-foreground">{formatMapTimestamp(startPt.capturedAt)}</p>
                      <p className="text-muted-foreground">
                        {startPt.address || `${startPt.lat.toFixed(5)}, ${startPt.lng.toFixed(5)}`}
                      </p>
                    </div>
                  </MarkerPopup>
                </RouteMarker>

                <RouteMarker at="end">
                  <MarkerContent>
                    <div className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-indigo-600 text-[10px] font-bold text-white shadow-md">
                      E
                    </div>
                  </MarkerContent>
                  <MarkerPopup closeButton className="max-w-64 pr-10">
                    <div className="space-y-1 text-xs">
                      <p className="font-semibold text-foreground">Latest Point</p>
                      <p className="text-muted-foreground">{formatMapTimestamp(endPt.capturedAt)}</p>
                      <p className="text-muted-foreground">
                        {endPt.address || `${endPt.lat.toFixed(5)}, ${endPt.lng.toFixed(5)}`}
                      </p>
                    </div>
                  </MarkerPopup>
                </RouteMarker>
              </MapRoute>
            ) : (
              <MapMarker longitude={startPt.lng} latitude={startPt.lat}>
                <MarkerContent>
                  <div className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-indigo-600 text-[10px] font-bold text-white shadow-md">
                    1
                  </div>
                </MarkerContent>
                <MarkerPopup closeButton className="max-w-64 pr-10">
                  <div className="space-y-1 text-xs">
                    <p className="font-semibold text-foreground">GPS Point</p>
                    <p className="text-muted-foreground">{formatMapTimestamp(startPt.capturedAt)}</p>
                    <p className="text-muted-foreground">
                      {startPt.address || `${startPt.lat.toFixed(5)}, ${startPt.lng.toFixed(5)}`}
                    </p>
                  </div>
                </MarkerPopup>
              </MapMarker>
            )}

            {intermediatePoints.map((pt) => (
              <MapMarker key={pt.id} longitude={pt.lng} latitude={pt.lat}>
                <MarkerContent>
                  <div className="h-3 w-3 rounded-full border-2 border-white bg-indigo-500 shadow" />
                </MarkerContent>
                <MarkerPopup closeButton className="max-w-64 pr-10">
                  <div className="space-y-1 text-xs">
                    <p className="font-semibold text-foreground">{formatMapTimestamp(pt.capturedAt)}</p>
                    <p className="text-muted-foreground">
                      {pt.address || `${pt.lat.toFixed(5)}, ${pt.lng.toFixed(5)}`}
                    </p>
                    <div className="flex items-center gap-1.5 pt-0.5">
                      {pt.activityState && <Badge variant="soft">{pt.activityState}</Badge>}
                      {pt.batteryLevel !== null && pt.batteryLevel !== undefined && (
                        <span className="text-muted-foreground">{pt.batteryLevel}% battery</span>
                      )}
                    </div>
                  </div>
                </MarkerPopup>
              </MapMarker>
            ))}
          </Map>
        </MapErrorBoundary>
      </div>
    </div>
  );
}

// =========================================================================
// 3. SMART ATTENDANCE GEO MAP (PUNCHES, FLAGGED ANOMALIES & FIELD VISITS)
// =========================================================================

export interface SmartPunchGeoItem {
  id: string;
  punchType?: string;
  captureMode?: string;
  punchTime?: string | Date | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
  geofenceStatus?: string;
  distanceFromBranchMeters?: number | null;
  faceMatchStatus?: string;
  faceMatchScore?: number | null;
  verificationStatus?: string;
  flagReason?: string | null;
  employee?: { firstName?: string; lastName?: string; employeeCode?: string } | null;
  branch?: { name?: string } | null;
  kiosk?: { name?: string } | null;
}

export interface FieldVisitGeoItem {
  id: string;
  clientName?: string;
  siteAddress?: string | null;
  purpose?: string | null;
  status?: string;
  checkInAt?: string | Date | null;
  checkOutAt?: string | Date | null;
  checkInLat?: number | string | null;
  checkInLng?: number | string | null;
  checkOutLat?: number | string | null;
  checkOutLng?: number | string | null;
  distanceKm?: number | null;
  employee?: { firstName?: string; lastName?: string; employeeCode?: string } | null;
}

export interface BranchGeoItem {
  id: string;
  name?: string;
  latitude?: number | string | null;
  longitude?: number | string | null;
  geofenceRadius?: number | string | null;
}

export function SmartAttendanceGeoMap({
  mode,
  punches,
  fieldVisits,
  branches,
  onReviewPunch,
  isReviewing = false,
}: {
  mode: "punches" | "flagged" | "field";
  punches: SmartPunchGeoItem[];
  fieldVisits: FieldVisitGeoItem[];
  branches: BranchGeoItem[];
  onReviewPunch?: (id: string, decision: "approved" | "rejected") => void;
  isReviewing?: boolean;
}) {
  const geoBranches = useMemo(() => {
    return branches
      .map((b) => {
        const lat = parseFiniteCoordinate(b.latitude);
        const lng = parseFiniteCoordinate(b.longitude);
        if (!isValidLatLng(lat, lng)) return null;
        return {
          id: b.id,
          name: b.name || "Branch",
          lat: lat!,
          lng: lng!,
          radiusMeters: clampGeofenceRadius(b.geofenceRadius, 500),
        };
      })
      .filter((x): x is { id: string; name: string; lat: number; lng: number; radiusMeters: number } => x !== null);
  }, [branches]);

  const branchGeofenceGeoJson = useMemo(() => {
    if (geoBranches.length === 0) return null;
    return buildGeofenceCollection(geoBranches);
  }, [geoBranches]);

  const geoPunches = useMemo(() => {
    if (mode === "field") return [];
    return punches
      .map((p) => {
        const lat = parseFiniteCoordinate(p.latitude);
        const lng = parseFiniteCoordinate(p.longitude);
        if (!isValidLatLng(lat, lng)) return null;
        return { ...p, lat: lat!, lng: lng! };
      })
      .filter((x): x is SmartPunchGeoItem & { lat: number; lng: number } => x !== null);
  }, [mode, punches]);

  const geoVisits = useMemo(() => {
    if (mode !== "field") return [];
    return fieldVisits
      .map((v) => {
        const lat = parseFiniteCoordinate(v.checkInLat ?? v.checkOutLat);
        const lng = parseFiniteCoordinate(v.checkInLng ?? v.checkOutLng);
        if (!isValidLatLng(lat, lng)) return null;
        return { ...v, lat: lat!, lng: lng! };
      })
      .filter((x): x is FieldVisitGeoItem & { lat: number; lng: number } => x !== null);
  }, [mode, fieldVisits]);

  const allPoints = useMemo<[number, number][]>(() => {
    const pts: [number, number][] = [];
    for (const p of geoPunches) pts.push([p.lng, p.lat]);
    for (const v of geoVisits) pts.push([v.lng, v.lat]);
    for (const b of geoBranches) pts.push([b.lng, b.lat]);
    return pts;
  }, [geoPunches, geoVisits, geoBranches]);

  const recordCount = mode === "field" ? geoVisits.length : geoPunches.length;
  const totalCount = mode === "field" ? fieldVisits.length : punches.length;
  const title =
    mode === "flagged"
      ? "Flagged Exceptions Map"
      : mode === "field"
      ? "Field Visits Location Map"
      : "Smart Punches & Branch Geofences Map";

  return (
    <div className="rounded-xl border border-border/80 bg-card shadow-xs overflow-hidden mb-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-border/70">
        <div className="flex flex-wrap items-center gap-2">
          <MapPin className="h-4 w-4 text-primary" />
          <span className="text-sm font-semibold text-foreground">{title}</span>
          <Badge variant="soft" className="text-xs">
            {recordCount} / {totalCount} geo-tagged
          </Badge>
          {geoBranches.length > 0 && (
            <Badge variant="soft" className="text-xs">
              {geoBranches.length} branch geofence{geoBranches.length === 1 ? "" : "s"}
            </Badge>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          {mode !== "field" ? (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
                Verified / Approved
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-600" />
                Flagged
              </span>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-600" />
              Field Visit
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" />
            Branch Geofence
          </span>
        </div>
      </div>

      {allPoints.length === 0 ? (
        <div className="p-5 text-center text-xs text-muted-foreground">
          No geo-tagged {mode === "field" ? "field visits" : "punches"} or configured branch coordinates found yet. Configure branch geofence pins in Organization &rarr; Branches or capture GPS punches to populate this map.
        </div>
      ) : (
        <div className="h-72 w-full">
          <MapErrorBoundary heightClassName="h-72">
            <Map center={allPoints[0] ?? DEFAULT_INDIA_CENTER} zoom={12}>
              <MapControls position="top-right" showZoom showFullscreen />
              <MapAutoFitBounds points={allPoints} />

              {branchGeofenceGeoJson && (
                <MapGeoJSON
                  id="smart-attendance-branch-geofences"
                  data={branchGeofenceGeoJson}
                  fillPaint={{ "fill-color": "#4f46e5", "fill-opacity": 0.12 }}
                  linePaint={{ "line-color": "#4f46e5", "line-width": 1.75, "line-opacity": 0.8 }}
                />
              )}

              {geoBranches.map((b) => (
                <MapMarker key={`branch-${b.id}`} longitude={b.lng} latitude={b.lat}>
                  <MarkerContent>
                    <div
                      className="flex h-7 w-7 items-center justify-center rounded-md border-2 border-white bg-indigo-600 text-white shadow"
                      aria-label={`${b.name} branch geofence`}
                    >
                      <Building2 className="h-3.5 w-3.5" />
                    </div>
                  </MarkerContent>
                  <MarkerTooltip>
                    {b.name} · {b.radiusMeters}m geofence
                  </MarkerTooltip>
                </MapMarker>
              ))}

              {geoPunches.map((p) => {
                const isFlagged = p.verificationStatus === "flagged";
                const isVerified = p.verificationStatus === "verified" || p.verificationStatus === "approved";
                const empName = `${p.employee?.firstName ?? ""} ${p.employee?.lastName ?? ""}`.trim() || "Employee";
                return (
                  <MapMarker key={p.id} longitude={p.lng} latitude={p.lat}>
                    <MarkerContent>
                      <div
                        className={cn(
                          "flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-white shadow-md",
                          isFlagged ? "bg-amber-600" : isVerified ? "bg-emerald-600" : "bg-slate-600",
                        )}
                        aria-label={`${empName} punch location`}
                      >
                        {isFlagged ? (
                          <ShieldAlert className="h-3.5 w-3.5" />
                        ) : isVerified ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <Clock className="h-3.5 w-3.5" />
                        )}
                      </div>
                    </MarkerContent>
                    <MarkerTooltip>
                      {empName} · {String(p.verificationStatus || "recorded")}
                    </MarkerTooltip>
                    <MarkerPopup closeButton className="max-w-72 pr-10">
                      <div className="space-y-1.5 text-xs">
                        <div>
                          <p className="font-semibold text-sm text-foreground">{empName}</p>
                          <p className="text-muted-foreground">
                            {p.employee?.employeeCode || "—"} · {p.branch?.name || p.kiosk?.name || "Unassigned"}
                          </p>
                        </div>
                        <p className="text-foreground capitalize">
                          {String(p.punchType || "punch").replace("_", " ")} · {formatMapTimestamp(p.punchTime)}
                        </p>
                        <div className="flex flex-wrap gap-1">
                          <Badge variant={isFlagged ? "warning" : isVerified ? "success" : "soft"} className="capitalize">
                            {p.verificationStatus || "recorded"}
                          </Badge>
                          {p.geofenceStatus && (
                            <Badge variant="soft" className="capitalize">
                              {String(p.geofenceStatus).replace("_", " ")}
                              {p.distanceFromBranchMeters != null ? ` (${Math.round(p.distanceFromBranchMeters)}m)` : ""}
                            </Badge>
                          )}
                        </div>
                        {p.flagReason && (
                          <p className="text-amber-700 dark:text-amber-400">{p.flagReason}</p>
                        )}
                        {isFlagged && onReviewPunch && (
                          <div className="flex items-center gap-2 pt-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="success"
                              disabled={isReviewing}
                              className="flex-1 min-h-11 text-xs"
                              onClick={() => onReviewPunch(p.id, "approved")}
                            >
                              Approve
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isReviewing}
                              className="flex-1 min-h-11 text-xs"
                              onClick={() => onReviewPunch(p.id, "rejected")}
                            >
                              Reject
                            </Button>
                          </div>
                        )}
                      </div>
                    </MarkerPopup>
                  </MapMarker>
                );
              })}

              {geoVisits.map((v) => {
                const empName = `${v.employee?.firstName ?? ""} ${v.employee?.lastName ?? ""}`.trim() || "Employee";
                return (
                  <MapMarker key={v.id} longitude={v.lng} latitude={v.lat}>
                    <MarkerContent>
                      <div
                        className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-sky-600 text-white shadow-md"
                        aria-label={`${v.clientName || "Field visit"} marker`}
                      >
                        <MapPin className="h-3.5 w-3.5" />
                      </div>
                    </MarkerContent>
                    <MarkerTooltip>
                      {v.clientName || "Field Visit"} · {empName}
                    </MarkerTooltip>
                    <MarkerPopup closeButton className="max-w-72 pr-10">
                      <div className="space-y-1.5 text-xs">
                        <div>
                          <p className="font-semibold text-sm text-foreground">{v.clientName || "Client Visit"}</p>
                          <p className="text-muted-foreground">{empName}</p>
                        </div>
                        <p className="text-muted-foreground">{v.siteAddress || v.purpose || "—"}</p>
                        <p className="text-foreground">In: {formatMapTimestamp(v.checkInAt)}</p>
                        {v.checkOutAt && <p className="text-foreground">Out: {formatMapTimestamp(v.checkOutAt)}</p>}
                        <div className="flex items-center gap-1.5">
                          <Badge variant={v.status === "checked_out" ? "success" : "info"} className="capitalize">
                            {String(v.status || "checked_in").replace("_", " ")}
                          </Badge>
                          {v.distanceKm != null && (
                            <span className="font-semibold text-foreground">{Number(v.distanceKm).toFixed(2)} km</span>
                          )}
                        </div>
                      </div>
                    </MarkerPopup>
                  </MapMarker>
                );
              })}
            </Map>
          </MapErrorBoundary>
        </div>
      )}
    </div>
  );
}
