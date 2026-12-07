"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import Image from "next/image";
import { MAP_CONFIG } from "@/components/listings/search-map";
import { reverseGeocodeLocation } from "@/lib/location/geocoding";
import { trackListingEvent } from "@/lib/analytics/listing-analytics";
import { useLanguage } from "@/lib/i18n/language-context";

interface LeafletMapInstance {
  remove: () => void;
  setView: (center: [number, number], zoom: number) => void;
  flyTo?: (center: [number, number], zoom: number, options?: { animate?: boolean; duration?: number }) => void;
  invalidateSize?: (animate?: boolean) => void;
  getSize?: () => { x: number; y: number };
  getZoom: () => number;
  zoomIn: () => void;
  zoomOut: () => void;
}

interface LeafletMarkerInstance {
  setLatLng: (center: [number, number]) => void;
  getLatLng: () => { lat: number; lng: number };
}

interface LeafletCircleInstance {
  setLatLng: (center: [number, number]) => void;
  setRadius: (radius: number) => void;
  setStyle: (style: { fillOpacity: number }) => void;
}

export interface LocationDetails {
  address?: string;
  apartment?: string;
  city?: string;
  district?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  countryCode?: string;
  formattedAddress?: string;
}

interface RealMapProps {
  address?: string;
  city?: string;
  country?: string;
  lat?: number;
  lng?: number;
  /** Keep a previously saved pin until the host deliberately changes address text. */
  preferInitialCoordinates?: boolean;
  showExactLocation?: boolean;
  /** Enables pin dragging, click-to-move, and address geocoding for host tools. */
  allowLocationEditing?: boolean;
  /** Defers the Leaflet bundle until this map reaches the viewport. */
  lazyLoad?: boolean;
  ariaLabel?: string;
  onLocationChange?: (lat: number, lng: number, details?: LocationDetails) => void;
  onLocationError?: (message: string) => void;
  /**
   * Keeps map controls clear of UI layered over the top of the map, such as
   * the address search field in the host onboarding flow.
   */
  zoomControlsPlacement?: "top-right" | "below-top-overlay";
  className?: string;
}

const DEFAULT_COORDINATES = { lat: 24.7136, lng: 46.6753 };

function hasValidCoordinates(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function RealMap({
  address = "",
  city = "Riyadh",
  country = "Saudi Arabia",
  lat: initialLat,
  lng: initialLng,
  preferInitialCoordinates = false,
  showExactLocation = true,
  allowLocationEditing = true,
  lazyLoad = false,
  ariaLabel,
  onLocationChange,
  onLocationError,
  zoomControlsPlacement = "top-right",
  className = "h-[220px] w-full rounded-3xl overflow-hidden border border-zinc-200 shadow-xs relative",
}: RealMapProps) {
  const { t } = useLanguage();
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);
  const resolvedAriaLabel = ariaLabel ?? t("ui_map_property_location_aria", "Property location map");
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<LeafletMapInstance | null>(null);
  const markerRef = useRef<LeafletMarkerInstance | null>(null);
  const circleRef = useRef<LeafletCircleInstance | null>(null);
  const isInternalUpdateRef = useRef(false);
  const didRunForwardGeocodeRef = useRef(false);
  const [shouldLoadMap, setShouldLoadMap] = useState(!lazyLoad);
  const [mapLoadError, setMapLoadError] = useState(false);
  const initialCoordinates = hasValidCoordinates(initialLat, initialLng)
    ? { lat: initialLat as number, lng: initialLng as number }
    : DEFAULT_COORDINATES;

  // Default to Riyadh coordinates if the saved/geocoded value is missing or
  // malformed. Leaflet throws on NaN coordinates, which must never take down
  // the surrounding listing editor.
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    ...initialCoordinates,
  });

  const [isLoadingGeocode, setIsLoadingGeocode] = useState(false);
  const reverseDebounceRef = useRef<NodeJS.Timeout | null>(null);
  const reverseCacheRef = useRef<Map<string, LocationDetails | null>>(new Map());
  const reverseRequestIdRef = useRef(0);

  // The public listing page keeps this heavy dependency below the fold. Host
  // editor maps opt out so their editable pin remains immediately available.
  useEffect(() => {
    if (!lazyLoad) {
      setShouldLoadMap(true);
      return;
    }
    const element = mapContainerRef.current;
    if (!element || typeof IntersectionObserver === "undefined") {
      setShouldLoadMap(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setShouldLoadMap(true);
          observer.disconnect();
        }
      },
      { rootMargin: "240px 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [lazyLoad]);

  // Synchronize internal coords when parent lat/lng props change from outside (e.g. autocomplete selection)
  useEffect(() => {
    if (typeof initialLat !== "number" || !Number.isFinite(initialLat) || typeof initialLng !== "number" || !Number.isFinite(initialLng)) return;

    // A click or drag has already updated this map locally. The matching
    // parent update is only an acknowledgement, not a command to reset it.
    if (isInternalUpdateRef.current) {
      isInternalUpdateRef.current = false;
      return;
    }

    if (initialLat !== coords.lat || initialLng !== coords.lng) {
      setCoords({ lat: initialLat, lng: initialLng });
    }
  }, [initialLat, initialLng, coords.lat, coords.lng]);

  // Reverse geocode when map pin changes position with debouncing & caching
  const handlePositionChange = useCallback(
    (newLat: number, newLng: number) => {
      if (!hasValidCoordinates(newLat, newLng)) {
        onLocationError?.(tRef.current("ui_map_invalid_coordinates", "We couldn't use that map location. Please choose another point."));
        return;
      }
      setCoords({ lat: newLat, lng: newLng });
      // Keep the visual pin responsive before the reverse-geocoding request
      // completes. This also persists the selected point if that request is
      // slow or unavailable.
      markerRef.current?.setLatLng([newLat, newLng]);
      if (mapInstanceRef.current) {
        const currentZoom = mapInstanceRef.current.getZoom();
        const safeZoom =
          typeof currentZoom === "number" && Number.isFinite(currentZoom) ? currentZoom : 14;
        mapInstanceRef.current.setView([newLat, newLng], safeZoom);
      }
      isInternalUpdateRef.current = true;
      onLocationChange?.(newLat, newLng);

      const requestId = ++reverseRequestIdRef.current;

      if (reverseDebounceRef.current) {
        clearTimeout(reverseDebounceRef.current);
      }

      setIsLoadingGeocode(true);
      reverseDebounceRef.current = setTimeout(async () => {
        const cacheKey = `${newLat.toFixed(5)},${newLng.toFixed(5)}`;
        const applyLocationChange = (details?: LocationDetails) => {
          if (requestId !== reverseRequestIdRef.current) return;

          isInternalUpdateRef.current = true;
          onLocationChange?.(newLat, newLng, details);
        };

        if (reverseCacheRef.current.has(cacheKey)) {
          applyLocationChange(reverseCacheRef.current.get(cacheKey) ?? undefined);
          if (requestId === reverseRequestIdRef.current) setIsLoadingGeocode(false);
          return;
        }

        try {
          const res = await reverseGeocodeLocation(newLat, newLng);
          if (res) {
            const details: LocationDetails = {
              address: res.streetAddress,
              apartment: res.apartment,
              district: res.district,
              city: res.city,
              state: res.state,
              postalCode: res.postalCode,
              country: res.country,
              countryCode: res.countryCode,
              formattedAddress: res.formattedAddress,
            };
            reverseCacheRef.current.set(cacheKey, details);
            applyLocationChange(details);
          } else {
            reverseCacheRef.current.set(cacheKey, null);
            applyLocationChange();
          }
        } catch {
          applyLocationChange();
        } finally {
          if (requestId === reverseRequestIdRef.current) setIsLoadingGeocode(false);
        }
      }, 350);
    },
    [onLocationChange]
  );

  // Forward Geocode: Update map center when text address/city changes from input boxes
  useEffect(() => {
    if (isInternalUpdateRef.current) {
      isInternalUpdateRef.current = false;
      return;
    }

    if (!allowLocationEditing || (!address && !city)) return;

    // A saved coordinate is authoritative on first render. This prevents an
    // automatic forward-geocode of the displayed address from overwriting it.
    if (!didRunForwardGeocodeRef.current) {
      didRunForwardGeocodeRef.current = true;
      if (preferInitialCoordinates && Number.isFinite(initialLat) && Number.isFinite(initialLng)) {
        return;
      }
    }

    const fullQuery = [address, city, country].filter(Boolean).join(", ");
    if (!fullQuery) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        setIsLoadingGeocode(true);
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(fullQuery)}&limit=1`,
          { signal: controller.signal, headers: { "User-Agent": "HomyzApp/1.0" } }
        );
        if (!response.ok) {
          throw new Error(tRef.current("ui_map_address_not_found", "We couldn't find that address. Move the pin or refine the address and try again."));
        }
        const data = await response.json();
        if (data && data.length > 0) {
          const newLat = parseFloat(data[0].lat);
          const newLng = parseFloat(data[0].lon);
          if (!hasValidCoordinates(newLat, newLng)) {
            throw new Error(tRef.current("ui_map_address_not_found", "We couldn't find that address. Move the pin or refine the address and try again."));
          }
          setCoords({ lat: newLat, lng: newLng });
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          onLocationError?.(err instanceof Error ? err.message : tRef.current("ui_map_address_resolve_err", "We couldn't resolve that address."));
        }
      } finally {
        setIsLoadingGeocode(false);
      }
    }, 800);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [address, allowLocationEditing, city, country, initialLat, initialLng, onLocationError, preferInitialCoordinates]);

  // Load Leaflet CSS and Initialize Map
  useEffect(() => {
    if (!shouldLoadMap || !mapContainerRef.current) return;
    if (!hasValidCoordinates(coords.lat, coords.lng)) {
      return;
    }

    // Load Leaflet CSS dynamically if not already loaded
    if (!document.getElementById("leaflet-css")) {
      const link = document.createElement("link");
      link.id = "leaflet-css";
      link.rel = "stylesheet";
      link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(link);
    }

    let isMounted = true;

    import("leaflet").then((L) => {
      if (!isMounted || !mapContainerRef.current) return;

      // Clean up previous instance if exists
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }

      const map = L.map(mapContainerRef.current, {
        center: [coords.lat, coords.lng],
        zoom: 14,
        zoomControl: false,
      });

      // Match the listings search map basemap so the host editor and listing pages look consistent.
      L.tileLayer(MAP_CONFIG.tileUrl, {
        attribution: MAP_CONFIG.attribution,
        maxZoom: MAP_CONFIG.maxZoom,
        minZoom: MAP_CONFIG.minZoom,
        subdomains: MAP_CONFIG.subdomains,
      }).addTo(map);

      // Custom Homyz Yellow Pin Icon
      const customPinIcon = L.divIcon({
        className: "homyz-custom-pin",
        html: `<div style="width: 40px; height: 40px; border-radius: 9999px; background-color: #FEE08B; border: 2px solid white; box-shadow: 0 4px 12px rgba(0,0,0,0.15); display: flex; items-center: center; justify-content: center; font-size: 18px; font-weight: 500; color: #09090b;">🏠</div>`,
        iconSize: [40, 40],
        iconAnchor: [20, 20],
      });

      // Marker: Render only when host permits exact location sharing or editing is enabled.
      // In approximate-location mode, the pin is strictly omitted to preserve host privacy.
      const shouldRenderMarker = Boolean(showExactLocation || allowLocationEditing);
      if (shouldRenderMarker) {
        const marker = L.marker([coords.lat, coords.lng], {
          icon: customPinIcon,
          draggable: allowLocationEditing,
        }).addTo(map);
        markerRef.current = marker;

        // Click on map to reposition marker and update inputs dynamically
        if (allowLocationEditing) {
          map.on("click", (e: { latlng: { lat: number; lng: number } }) => {
            const { lat: clickLat, lng: clickLng } = e.latlng;
            handlePositionChange(clickLat, clickLng);
          });

          // Drag marker to reposition and update inputs dynamically
          marker.on("dragend", () => {
            const position = marker.getLatLng();
            handlePositionChange(position.lat, position.lng);
          });
        }
      } else {
        markerRef.current = null;
      }

      // Radial Glow Area Circle (Matching Homyz location sharing design)
      const circle = L.circle([coords.lat, coords.lng], {
        color: showExactLocation ? "#FEE08B" : "#d97706",
        fillColor: "#FEE08B",
        fillOpacity: showExactLocation ? 0.25 : 0.35,
        radius: showExactLocation ? 180 : 1_000,
        weight: showExactLocation ? 1.5 : 2,
      }).addTo(map);

      circleRef.current = circle;
      mapInstanceRef.current = map;

      // Ensure Leaflet computes a non-zero pane size when mounted inside tabs or collapsed drawers
      if (typeof ResizeObserver !== "undefined" && mapContainerRef.current) {
        const resizeObserver = new ResizeObserver((entries) => {
          const rect = entries[0]?.contentRect;
          if (rect && rect.width > 0 && rect.height > 0 && mapInstanceRef.current) {
            mapInstanceRef.current.invalidateSize?.(false);
          }
        });
        resizeObserver.observe(mapContainerRef.current);
        (map as LeafletMapInstance & { __resizeObserver?: ResizeObserver }).__resizeObserver = resizeObserver;
      }
    }).catch(() => {
      if (isMounted) setMapLoadError(true);
    });

    return () => {
      isMounted = false;
      if (mapInstanceRef.current) {
        const maybeObserver = (
          mapInstanceRef.current as LeafletMapInstance & { __resizeObserver?: ResizeObserver }
        ).__resizeObserver;
        maybeObserver?.disconnect();
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [allowLocationEditing, handlePositionChange, shouldLoadMap, showExactLocation]);

  // Update map center & marker when coords or showExactLocation changes
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    if (!hasValidCoordinates(coords.lat, coords.lng)) {
      return;
    }

    const container = mapContainerRef.current;
    const rawZoom = mapInstanceRef.current.getZoom();
    const targetZoom =
      typeof rawZoom === "number" && Number.isFinite(rawZoom)
        ? rawZoom
        : showExactLocation
          ? 14
          : 13;
    const mapSize =
      typeof mapInstanceRef.current.getSize === "function"
        ? mapInstanceRef.current.getSize()
        : null;
    const hasRenderableViewport = Boolean(
      container &&
        container.isConnected &&
        container.offsetWidth > 0 &&
        container.offsetHeight > 0 &&
        (!mapSize ||
          (Number.isFinite(mapSize.x) &&
            Number.isFinite(mapSize.y) &&
            mapSize.x > 0 &&
            mapSize.y > 0)),
    );

    // Leaflet's flyTo divides by container size and throws `Invalid LatLng object: (NaN, NaN)`
    // when the container has 0x0 dimensions (e.g., hidden tab/drawer). Fall back to setView.
    try {
      if (hasRenderableViewport && typeof mapInstanceRef.current.flyTo === "function") {
        mapInstanceRef.current.flyTo([coords.lat, coords.lng], targetZoom, { duration: 0.8 });
      } else {
        mapInstanceRef.current.setView([coords.lat, coords.lng], targetZoom);
      }
    } catch {
      mapInstanceRef.current.setView([coords.lat, coords.lng], targetZoom);
    }
    if (markerRef.current) {
      markerRef.current.setLatLng([coords.lat, coords.lng]);
    }

    if (circleRef.current) {
      circleRef.current.setLatLng([coords.lat, coords.lng]);
      circleRef.current.setRadius(showExactLocation ? 180 : 1_000);
      circleRef.current.setStyle({ fillOpacity: showExactLocation ? 0.25 : 0.35 });
    }
  }, [coords, showExactLocation]);

  const handleZoomIn = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.zoomIn();
      trackListingEvent({
        eventType: "map_interacted",
        metadata: { action: "zoom_in" },
      });
    }
  };

  const handleZoomOut = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.zoomOut();
      trackListingEvent({
        eventType: "map_interacted",
        metadata: { action: "zoom_out" },
      });
    }
  };

  return (
    <div className={className}>
      <div ref={mapContainerRef} className="w-full h-full z-0" role="img" aria-label={resolvedAriaLabel} aria-busy={!shouldLoadMap} />

      {!shouldLoadMap && !mapLoadError && (
        <div className="absolute inset-0 flex items-center justify-center bg-zinc-100 text-xs text-[#727272]">
          {t("ui_map_loading", "Loading map…")}
        </div>
      )}

      {mapLoadError && (
        <div role="status" className="absolute inset-0 flex items-center justify-center bg-zinc-100 px-4 text-center text-xs text-zinc-600">
          {t("ui_map_unavailable", "Map details are temporarily unavailable.")}
        </div>
      )}

      {/* Geocoding Loading Indicator */}
      {isLoadingGeocode && (
        <div className="absolute top-3 left-3 bg-white/95 dark:bg-zinc-800/95 backdrop-blur-md px-3 py-1.5 rounded-full border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 shadow-xs z-10 flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
          {t("ui_map_updating_address", "Updating address details...")}
        </div>
      )}

      {/* Privacy Note for Approximate Location Mode */}
      {!showExactLocation && !allowLocationEditing && shouldLoadMap && !mapLoadError && (
        <div className="absolute bottom-3 left-3 z-10 rounded-full border border-zinc-200/90 bg-white/95 px-3 py-1.5 text-[11px] font-medium text-zinc-700 shadow-sm backdrop-blur-xs">
          {t("ui_map_approximate_note", "Approximate location · Exact location provided after booking")}
        </div>
      )}

      {/* Zoom Controls Overlay */}
      {!mapLoadError && shouldLoadMap && <div className={`absolute right-3 z-10 flex flex-col items-center gap-3 text-xs font-medium text-zinc-800 dark:text-zinc-100 sm:right-4 ${
        zoomControlsPlacement === "below-top-overlay" ? "top-3 sm:top-[6.5rem]" : "top-3"
      }`}>
        <button
          type="button"
          onClick={handleZoomIn}
          className="w-8 h-8 flex items-center justify-center bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 border border-transparent dark:border-zinc-700 cursor-pointer rounded-full transition-colors text-2xl font-normal shadow-md"
          title={t("ui_map_zoom_in", "Zoom in")}
        >
          +
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          className="w-8 h-8 flex items-center justify-center bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 border border-transparent dark:border-zinc-700 cursor-pointer rounded-full transition-colors text-2xl font-normal shadow-md"
          title={t("ui_map_zoom_out", "Zoom out")}
        >
          <Image src="/images/icons/minus-icon.svg" alt={t("ui_map_zoom_out", "Zoom out")} width={14} height={14} className="size-3.5 object-contain dark:invert" />
        </button>
      </div>}
    </div>
  );
}
