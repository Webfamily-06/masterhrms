"use client";

import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  MapPin,
  Navigation,
  Search,
  RefreshCw,
  Send,
  Radio,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface ChatLocationPayload {
  latitude: number;
  longitude: number;
  placeName?: string;
  address?: string;
  accuracyMeters?: number;
  isLive?: boolean;
  durationMinutes?: number;
}

interface SearchResultItem {
  latitude: number;
  longitude: number;
  placeName: string;
  address: string;
}

interface LocationPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSendLocation: (payload: ChatLocationPayload) => Promise<void> | void;
  isSending?: boolean;
}

const DEFAULT_COORDS = {
  latitude: 13.0827,
  longitude: 80.2707,
  placeName: "Office / City Center",
  address: "Chennai, Tamil Nadu",
};

/**
 * Extracts latitude/longitude from pasted Google Maps URLs or plain "lat, lng" input.
 */
export function parseCoordinatesOrGoogleMapsUrl(
  input: string
): { latitude: number; longitude: number } | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Pattern 1: @lat,lng (Google Maps share URLs)
  const atMatch = trimmed.match(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    const lat = Number(atMatch[1]);
    const lng = Number(atMatch[2]);
    if (isValidLatLng(lat, lng)) return { latitude: lat, longitude: lng };
  }

  // Pattern 2: q=lat,lng or ll=lat,lng or query=lat,lng
  const queryMatch = trimmed.match(/(?:[?&](?:q|ll|query|center)=)(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/i);
  if (queryMatch) {
    const lat = Number(queryMatch[1]);
    const lng = Number(queryMatch[2]);
    if (isValidLatLng(lat, lng)) return { latitude: lat, longitude: lng };
  }

  // Pattern 3: Raw "13.0827, 80.2707"
  const rawMatch = trimmed.match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (rawMatch) {
    const lat = Number(rawMatch[1]);
    const lng = Number(rawMatch[2]);
    if (isValidLatLng(lat, lng)) return { latitude: lat, longitude: lng };
  }

  return null;
}

function isValidLatLng(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

export function LocationPickerDialog({
  open,
  onOpenChange,
  onSendLocation,
  isSending = false,
}: LocationPickerDialogProps) {
  const [latitude, setLatitude] = useState<number>(DEFAULT_COORDS.latitude);
  const [longitude, setLongitude] = useState<number>(DEFAULT_COORDS.longitude);
  const [placeName, setPlaceName] = useState<string>(DEFAULT_COORDS.placeName);
  const [address, setAddress] = useState<string>(DEFAULT_COORDS.address);
  const [accuracyMeters, setAccuracyMeters] = useState<number | undefined>(undefined);
  const [shareMode, setShareMode] = useState<"pin" | "live">("pin");

  const [searchText, setSearchText] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [locatingGps, setLocatingGps] = useState(false);

  useEffect(() => {
    if (!open) {
      setSearchResults([]);
      return;
    }
  }, [open]);

  const handleUseCurrentLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast.error("Browser geolocation is not supported on this device.");
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const acc = Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : undefined;
        setLatitude(lat);
        setLongitude(lng);
        setAccuracyMeters(acc);
        setPlaceName("Current GPS Location");
        setAddress(`${lat}, ${lng}`);

        try {
          const rev: any = await api.get(
            `/api/chat/location/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
          );
          const rPlace = rev?.placeName || rev?.data?.placeName;
          const rAddr = rev?.address || rev?.data?.address;
          if (rPlace) setPlaceName(rPlace);
          if (rAddr) setAddress(rAddr);
        } catch {
          // Keep coordinate fallback
        } finally {
          setLocatingGps(false);
        }
      },
      (err) => {
        setLocatingGps(false);
        if (err.code === err.PERMISSION_DENIED) {
          toast.error("Location permission denied. Search a place or paste Google Maps link instead.");
        } else {
          toast.error("Could not acquire GPS fix. Search an address or enter coordinates.");
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
    );
  };

  const handleSearch = async () => {
    const q = searchText.trim();
    if (!q) return;

    const parsed = parseCoordinatesOrGoogleMapsUrl(q);
    if (parsed) {
      setLatitude(Number(parsed.latitude.toFixed(6)));
      setLongitude(Number(parsed.longitude.toFixed(6)));
      setAccuracyMeters(undefined);
      setSearchResults([]);
      try {
        const rev: any = await api.get(
          `/api/chat/location/reverse?lat=${encodeURIComponent(parsed.latitude)}&lng=${encodeURIComponent(parsed.longitude)}`
        );
        const rPlace = rev?.placeName || rev?.data?.placeName;
        const rAddr = rev?.address || rev?.data?.address;
        setPlaceName(rPlace || "Google Maps Pin");
        setAddress(rAddr || `${parsed.latitude.toFixed(5)}, ${parsed.longitude.toFixed(5)}`);
      } catch {
        setPlaceName("Google Maps Pin");
        setAddress(`${parsed.latitude.toFixed(5)}, ${parsed.longitude.toFixed(5)}`);
      }
      return;
    }

    setSearching(true);
    try {
      const res: any = await api.get(`/api/chat/location/search?q=${encodeURIComponent(q)}`);
      const list: SearchResultItem[] = res?.results || res?.data?.results || [];
      setSearchResults(list);
      if (list.length === 0) {
        toast.info("No matching places found. Try a broader query or paste a Google Maps URL / coordinates.");
      }
    } catch {
      toast.error("Location search failed.");
    } finally {
      setSearching(false);
    }
  };

  const embedUrl = `https://maps.google.com/maps?q=${encodeURIComponent(
    `${latitude},${longitude}`
  )}&z=15&output=embed`;
  const externalMapsUrl = `https://www.google.com/maps?q=${encodeURIComponent(
    `${latitude},${longitude}`
  )}`;

  const handleConfirmSend = async () => {
    if (!isValidLatLng(latitude, longitude)) {
      toast.error("Please enter valid latitude (-90..90) and longitude (-180..180).");
      return;
    }
    await onSendLocation({
      latitude: Number(latitude.toFixed(6)),
      longitude: Number(longitude.toFixed(6)),
      placeName: placeName.trim() || "Pinned Location",
      address: address.trim() || undefined,
      accuracyMeters,
      isLive: shareMode === "live",
      durationMinutes: shareMode === "live" ? 60 : undefined,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="location-picker-dialog"
        className="sm:max-w-xl w-[calc(100vw-2rem)] max-w-full overflow-x-hidden font-sans"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold text-foreground">
            <span className="size-8 rounded-lg bg-emerald-500/15 text-emerald-600 inline-flex items-center justify-center">
              <MapPin className="size-4" />
            </span>
            <span>Share Location</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Use your GPS location, search any address, or paste a map link or coordinates.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3.5 py-1 min-w-0">
          {/* Search + GPS Action Row */}
          <div className="flex flex-col sm:flex-row gap-2 min-w-0">
            <div className="relative flex-1 flex gap-1.5 min-w-0">
              <div className="relative flex-1 min-w-0">
                <Search className="size-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  data-testid="input-location-search"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleSearch();
                    }
                  }}
                  placeholder="Search place, paste map link, or lat, lng..."
                  className="pl-8 h-9 text-xs"
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                data-testid="btn-location-search"
                onClick={() => void handleSearch()}
                disabled={searching || !searchText.trim()}
                className="h-9 px-3 text-xs shrink-0"
              >
                {searching ? <RefreshCw className="size-3.5 animate-spin" /> : "Find"}
              </Button>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="btn-use-current-location"
              onClick={handleUseCurrentLocation}
              disabled={locatingGps}
              className="h-9 px-3 text-xs gap-1.5 shrink-0 border-emerald-500/40 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400"
            >
              {locatingGps ? (
                <RefreshCw className="size-3.5 animate-spin" />
              ) : (
                <Navigation className="size-3.5" />
              )}
              <span>My Location</span>
            </Button>
          </div>

          {/* Search Suggestions Dropdown List */}
          {searchResults.length > 0 && (
            <div
              data-testid="location-search-results"
              className="max-h-36 overflow-y-auto rounded-lg border border-border bg-muted/30 divide-y divide-border/60"
            >
              {searchResults.map((item, idx) => (
                <button
                  key={`${item.latitude}-${item.longitude}-${idx}`}
                  type="button"
                  onClick={() => {
                    setLatitude(Number(item.latitude.toFixed(6)));
                    setLongitude(Number(item.longitude.toFixed(6)));
                    setPlaceName(item.placeName);
                    setAddress(item.address);
                    setAccuracyMeters(undefined);
                    setSearchResults([]);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-muted/70 transition-colors flex items-start gap-2 cursor-pointer"
                >
                  <MapPin className="size-3.5 text-emerald-600 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate mb-0">
                      {item.placeName}
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate mb-0">
                      {item.address}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Embedded Google Maps Preview */}
          <div className="relative rounded-xl overflow-hidden border border-border/80 bg-muted/30">
            <iframe
              key={`${latitude}-${longitude}`}
              data-testid="google-map-picker-iframe"
              title="Location Preview"
              src={embedUrl}
              className="w-full h-56 border-0 bg-muted"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
            <div className="px-3 py-2 bg-card border-t border-border/70 flex items-center justify-between gap-2 min-w-0 overflow-hidden">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-foreground truncate mb-0">
                  {placeName || "Pinned Location"}
                </p>
                <p className="text-[11px] text-muted-foreground truncate mb-0">
                  {address || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`}
                  {accuracyMeters !== undefined ? ` (±${accuracyMeters}m)` : ""}
                </p>
              </div>
            </div>
          </div>

          {/* Label + Fine-tuned Coordinates + Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-1 space-y-1">
              <Label className="text-[11px] font-medium text-muted-foreground">
                Location Label
              </Label>
              <Input
                data-testid="input-location-label"
                value={placeName}
                onChange={(e) => setPlaceName(e.target.value)}
                placeholder="e.g. Client Site / Office"
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-medium text-muted-foreground">
                Latitude
              </Label>
              <Input
                data-testid="input-location-lat"
                type="number"
                step="0.000001"
                value={Number.isFinite(latitude) ? latitude : ""}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (!Number.isNaN(v)) setLatitude(v);
                }}
                className="h-8 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-medium text-muted-foreground">
                Longitude
              </Label>
              <Input
                data-testid="input-location-lng"
                type="number"
                step="0.000001"
                value={Number.isFinite(longitude) ? longitude : ""}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (!Number.isNaN(v)) setLongitude(v);
                }}
                className="h-8 text-xs font-mono"
              />
            </div>
          </div>

          {/* Pin vs Live Location Toggle */}
          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => setShareMode("pin")}
              className={cn(
                "flex-1 h-8 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer",
                shareMode === "pin"
                  ? "bg-primary/10 text-primary border-primary/40 font-semibold"
                  : "bg-background text-muted-foreground border-border hover:bg-muted/50"
              )}
            >
              <MapPin className="size-3.5" />
              <span>Send Current Pin</span>
            </button>
            <button
              type="button"
              onClick={() => setShareMode("live")}
              className={cn(
                "flex-1 h-8 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer",
                shareMode === "live"
                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/40 font-semibold"
                  : "bg-background text-muted-foreground border-border hover:bg-muted/50"
              )}
            >
              <Radio className="size-3.5" />
              <span>Share Live Location (1h)</span>
            </button>
          </div>
        </div>

        <DialogFooter className="gap-2 pt-2 border-t border-border/60">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="text-xs"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            data-testid="btn-confirm-send-location"
            disabled={isSending || !isValidLatLng(latitude, longitude)}
            onClick={() => void handleConfirmSend()}
            className="text-xs gap-1.5"
          >
            <Send className="size-3.5" />
            <span>{isSending ? "Sending..." : "Send Location"}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
