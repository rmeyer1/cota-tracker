import { useEffect } from "react";
import { Marker, Popup, type MapLibreMap } from "maplibre-gl";
import { createUserMarkerElement } from "./markerElements";
import { buildLocationPopupElement } from "./popupElements";
import type { UserLocation } from "./types";

const USER_Z_INDEX = "700";

export function useUserMarker(
  mapRef: { current: MapLibreMap | null },
  userLocation: UserLocation | null
): void {
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !userLocation) return;
    const element = createUserMarkerElement();
    element.style.zIndex = USER_Z_INDEX;
    const popup = new Popup({
      closeButton: false,
      closeOnClick: true,
      focusAfterOpen: false,
    }).setDOMContent(buildLocationPopupElement());
    const marker = new Marker({ element, anchor: "center" })
      .setLngLat([userLocation.longitude, userLocation.latitude])
      .setPopup(popup)
      .addTo(map);
    return () => {
      marker.remove();
    };
  }, [mapRef, userLocation]);
}
