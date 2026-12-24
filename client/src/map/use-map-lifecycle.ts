import { useEffect, useRef, useState } from "react";
import type { MapLibreMap } from "maplibre-gl";
import type { MapTheme } from "@/config/mapStyles";
import { applyMapTheme, createMap } from "./createMap";
import { createCameraControls } from "./cameraControls";
import { attachTestMap } from "./testBridge";
import type { MapControls, UserLocation } from "./types";

export interface MapLifecycleOptions {
  containerRef: { current: HTMLDivElement | null };
  theme: MapTheme;
  userLocation: UserLocation | null;
  reducedMotion?: boolean;
  onMapReady?: (controls: MapControls) => void;
}

export interface MapLifecycleState {
  mapRef: { current: MapLibreMap | null };
  styleReadyRef: { current: boolean };
  styleVersion: number;
}

interface MapInitRefs {
  map: { current: MapLibreMap | null };
  styleReady: { current: boolean };
  theme: { current: MapTheme };
  user: { current: UserLocation | null };
  reduced: { current: boolean };
  onReady: { current: ((controls: MapControls) => void) | undefined };
}

function initMap(
  container: HTMLDivElement,
  refs: MapInitRefs,
  onStyleLoad: () => void
): () => void {
  const map = createMap({
    container,
    theme: refs.theme.current,
    userLocation: refs.user.current,
  });
  attachTestMap(map);
  const handleStyleLoading = () => {
    refs.styleReady.current = false;
  };
  const handleStyleLoad = () => {
    refs.styleReady.current = true;
    onStyleLoad();
  };
  map.on("styledataloading", handleStyleLoading);
  map.on("style.load", handleStyleLoad);
  refs.map.current = map;
  refs.onReady.current?.(
    createCameraControls(map, () => refs.user.current, {
      isReducedMotion: () => refs.reduced.current,
    })
  );
  return () => {
    map.off("styledataloading", handleStyleLoading);
    map.off("style.load", handleStyleLoad);
    map.remove();
    refs.map.current = null;
    refs.styleReady.current = false;
  };
}

export function useMapLifecycle({
  containerRef,
  theme,
  userLocation,
  reducedMotion = false,
  onMapReady,
}: MapLifecycleOptions): MapLifecycleState {
  const mapRef = useRef<MapLibreMap | null>(null);
  const themeRef = useRef(theme);
  const userRef = useRef(userLocation);
  const reducedRef = useRef(reducedMotion);
  const centeredRef = useRef(false);
  const callbackRef = useRef(onMapReady);
  const styleReadyRef = useRef(false);
  const [styleVersion, setStyleVersion] = useState(0);
  themeRef.current = theme;
  userRef.current = userLocation;
  reducedRef.current = reducedMotion;
  callbackRef.current = onMapReady;

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;
    const refs: MapInitRefs = {
      map: mapRef,
      styleReady: styleReadyRef,
      theme: themeRef,
      user: userRef,
      reduced: reducedRef,
      onReady: callbackRef,
    };
    return initMap(container, refs, () => setStyleVersion((version) => version + 1));
  }, [containerRef]);

  useEffect(() => {
    const map = mapRef.current;
    if (map) applyMapTheme(map, theme);
  }, [theme]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !userLocation || centeredRef.current) return;
    centeredRef.current = true;
    map.jumpTo({ center: [userLocation.longitude, userLocation.latitude], zoom: 13 });
  }, [userLocation]);

  return { mapRef, styleReadyRef, styleVersion };
}
