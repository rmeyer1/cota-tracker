import type { Popup } from "maplibre-gl";
import { createElement } from "./dom";

export interface StopPopupData {
  stopId: string;
  stopName: string;
}

/** Builds the DOM for a tappable stop popup without inline HTML templates. */
export function buildStopPopupElement(stop: StopPopupData): HTMLDivElement {
  const root = createElement("div", "map-popup map-popup-stop");
  root.appendChild(createElement("div", "map-popup-title", stop.stopName));
  root.appendChild(createElement("div", "map-popup-muted", `Stop ${stop.stopId}`));
  return root;
}

export function attachStopPopup(popup: Popup, stop: StopPopupData): void {
  popup.setDOMContent(buildStopPopupElement(stop));
}
