import { createElement } from "./dom";
import type { MapVehicle, TrafficCamera, TrafficCameraView, TrafficIncident } from "./types";

function createPopupRoot(extraClass = ""): HTMLDivElement {
  return createElement("div", `map-popup${extraClass ? ` ${extraClass}` : ""}`);
}

export function buildVehiclePopupElement(vehicle: MapVehicle): HTMLDivElement {
  const root = createPopupRoot();
  root.appendChild(createElement("div", "map-popup-title", `Route ${vehicle.routeId}`));
  root.appendChild(
    createElement("div", "map-popup-muted", `Vehicle ${vehicle.label || vehicle.vehicleId}`)
  );
  root.appendChild(
    createElement(
      "div",
      "map-popup-row",
      `Status: ${vehicle.currentStatus.replace(/_/g, " ")}`
    )
  );
  if (vehicle.speed > 0) {
    root.appendChild(
      createElement("div", "map-popup-row", `Speed: ${Math.round(vehicle.speed * 2.237)} mph`)
    );
  }
  return root;
}

export function buildIncidentPopupElement(incident: TrafficIncident): HTMLDivElement {
  const root = createPopupRoot("map-popup-incident");
  const tone = incident.isRoadClosed ? "map-popup-danger" : "map-popup-warn";
  root.appendChild(
    createElement(
      "div",
      `map-popup-title ${tone}`,
      incident.isRoadClosed ? "🚧 Road Closed" : "⚠️ Traffic Incident"
    )
  );
  root.appendChild(createElement("div", "map-popup-strong", incident.roadName));
  root.appendChild(createElement("div", "map-popup-muted map-popup-description", incident.description));
  return root;
}

function appendCameraImage(root: HTMLDivElement, view?: TrafficCameraView): void {
  const imageUrl = view?.smallUrl || "";
  if (!imageUrl) return;
  const image = createElement("img", "map-popup-image");
  image.src = imageUrl;
  image.alt = "Traffic camera";
  image.loading = "lazy";
  root.appendChild(image);
}

function appendCameraMeta(
  root: HTMLDivElement,
  camera: TrafficCamera,
  view?: TrafficCameraView
): void {
  if (view?.mainRoute) {
    root.appendChild(createElement("div", "map-popup-row", `Route: ${view.mainRoute}`));
  }
  if (view?.direction) {
    root.appendChild(createElement("div", "map-popup-row", `Direction: ${view.direction}`));
  }
  if (camera.description) {
    root.appendChild(createElement("div", "map-popup-muted map-popup-description", camera.description));
  }
}

function appendCameraLink(root: HTMLDivElement, view?: TrafficCameraView): void {
  const largeUrl = view?.largeUrl || "";
  if (!largeUrl) return;
  const link = createElement("a", "map-popup-link", "View Live Feed →");
  link.href = largeUrl;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  root.appendChild(link);
}

export function buildCameraPopupElement(camera: TrafficCamera): HTMLDivElement {
  const root = createPopupRoot();
  const view = camera.cameraViews[0];
  root.appendChild(
    createElement("div", "map-popup-title", camera.location || "Traffic Camera")
  );
  appendCameraImage(root, view);
  appendCameraMeta(root, camera, view);
  appendCameraLink(root, view);
  return root;
}

export function buildLocationPopupElement(): HTMLDivElement {
  const root = createPopupRoot();
  root.appendChild(createElement("div", "map-popup-title", "Your Location"));
  return root;
}
