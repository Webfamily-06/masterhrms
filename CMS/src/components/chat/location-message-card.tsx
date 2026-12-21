"use client";

import React from "react";
import { Radio } from "lucide-react";
import { sanitizeSafeHref } from "@/lib/html-sanitizer";

export interface ParsedLocationData {
  latitude: number;
  longitude: number;
  placeName: string;
  address?: string;
  accuracyMeters?: number;
  isLive?: boolean;
  durationMinutes?: number;
  mapsUrl: string;
}

/**
 * Extracts structured or legacy text location payloads from a chat message.
 */
export function parseLocationFromMessage(msg: {
  eventType?: string;
  eventMetadata?: any;
  content?: string;
}): ParsedLocationData | null {
  if (msg.eventType === "location" && msg.eventMetadata) {
    const meta = msg.eventMetadata;
    const lat = Number(meta.latitude);
    const lng = Number(meta.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return {
        latitude: lat,
        longitude: lng,
        placeName: meta.placeName || "Shared Location",
        address: meta.address || undefined,
        accuracyMeters: typeof meta.accuracyMeters === "number" ? meta.accuracyMeters : undefined,
        isLive: Boolean(meta.isLive),
        durationMinutes: typeof meta.durationMinutes === "number" ? meta.durationMinutes : undefined,
        mapsUrl: meta.mapsUrl || `https://www.google.com/maps?q=${lat},${lng}`,
      };
    }
  }

  const content = (msg.content || "").trim();
  if (!content) return null;

  // Match legacy text format: "Location: Address [13.01869, 80.20676] (±56m)"
  const bracketMatch = content.match(
    /(?:Live\s+Location|Location)[^:]*:\s*(.+?)\s*\[\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\](?:\s*\(±(\d+)m\))?/i
  );
  if (bracketMatch) {
    const lat = Number(bracketMatch[2]);
    const lng = Number(bracketMatch[3]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return {
        latitude: lat,
        longitude: lng,
        placeName: bracketMatch[1].trim() || "Shared Location",
        accuracyMeters: bracketMatch[4] ? Number(bracketMatch[4]) : undefined,
        isLive: /^.*live\s+location/i.test(content),
        mapsUrl: `https://www.google.com/maps?q=${lat},${lng}`,
      };
    }
  }

  // Match degree format: "Live Location (1h): Campus (13.0827° N, 80.2707° E)"
  const degreeMatch = content.match(
    /(?:Live\s+Location|Location)[^:]*:\s*(.+?)\s*\(\s*(-?\d+(?:\.\d+)?)°?\s*([NS])?\s*,\s*(-?\d+(?:\.\d+)?)°?\s*([EW])?\s*\)/i
  );
  if (degreeMatch) {
    let lat = Number(degreeMatch[2]);
    let lng = Number(degreeMatch[4]);
    if (degreeMatch[3]?.toUpperCase() === "S") lat = -Math.abs(lat);
    if (degreeMatch[5]?.toUpperCase() === "W") lng = -Math.abs(lng);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return {
        latitude: lat,
        longitude: lng,
        placeName: degreeMatch[1].trim() || "Shared Location",
        isLive: /^.*live\s+location/i.test(content),
        mapsUrl: `https://www.google.com/maps?q=${lat},${lng}`,
      };
    }
  }

  return null;
}

export function LocationMessageCard({ location }: { location: ParsedLocationData }) {
  const lat = Number.isFinite(location.latitude) ? location.latitude : 0;
  const lng = Number.isFinite(location.longitude) ? location.longitude : 0;
  const embedUrl = `https://maps.google.com/maps?q=${encodeURIComponent(
    `${lat},${lng}`
  )}&z=15&output=embed`;

  return (
    <div
      data-testid="chat-location-card"
      className="mt-1 rounded-xl overflow-hidden border border-border/80 bg-card w-[250px] sm:w-[300px] shadow-2xs"
    >
      <div className="relative h-36 w-full bg-muted/40 overflow-hidden">
        <iframe
          title={`Map - ${location.placeName}`}
          src={embedUrl}
          sandbox="allow-scripts allow-same-origin"
          className="w-full h-full border-0 pointer-events-auto"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
        {location.isLive && (
          <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-card/95 text-foreground border border-border/70 shadow-xs backdrop-blur-xs">
            <Radio className="size-3 text-emerald-600 animate-pulse" />
            <span>Live Location</span>
          </span>
        )}
      </div>

      <a
        href={sanitizeSafeHref(location.mapsUrl, false)}
        target="_blank"
        rel="noopener noreferrer"
        data-testid="link-open-location-map"
        className="block p-2.5 space-y-1 hover:bg-muted/40 transition-colors"
      >
        <div className="min-w-0">
          <p className="text-xs font-semibold text-foreground truncate mb-0">
            {location.placeName}
          </p>
          {location.address && location.address !== location.placeName && (
            <p className="text-[11px] text-muted-foreground line-clamp-2 mb-0">
              {location.address}
            </p>
          )}
          <p className="text-[10px] font-mono text-muted-foreground mt-0.5 mb-0">
            {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
            {location.accuracyMeters !== undefined ? ` (±${location.accuracyMeters}m)` : ""}
          </p>
        </div>
      </a>
    </div>
  );
}
