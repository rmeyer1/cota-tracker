import { normalizeRouteColor } from "./color";
import { createElement, createSvg } from "./dom";

function buildBusPin(color: string, label: string): HTMLDivElement {
  const routeColor = normalizeRouteColor(color);
  const pin = createElement("div", "bus-marker-pin");
  const icon = createSvg("svg", {
    width: "40",
    height: "56",
    viewBox: "0 0 40 56",
    fill: "none",
  });
  icon.appendChild(createSvg("polygon", { points: "20,52 14,42 26,42", fill: routeColor }));
  icon.appendChild(
    createSvg("rect", {
      x: "4",
      y: "2",
      width: "32",
      height: "40",
      rx: "7",
      fill: routeColor,
      stroke: "white",
      "stroke-width": "2",
    })
  );
  icon.appendChild(
    createSvg("rect", {
      x: "8",
      y: "5",
      width: "24",
      height: "9",
      rx: "3",
      fill: "white",
      opacity: "0.88",
    })
  );
  const text = createSvg("text", {
    x: "20",
    y: "32",
    "text-anchor": "middle",
    "font-size": "11",
    "font-weight": "800",
    fill: "white",
  });
  text.textContent = label;
  icon.appendChild(text);
  pin.appendChild(icon);
  return pin;
}

export function createBusMarkerElement(color: string, label: string): HTMLDivElement {
  const root = createElement("div", "map-marker map-marker-bus");
  root.appendChild(buildBusPin(color, label));
  return root;
}

export function updateBusMarkerElement(
  root: HTMLElement,
  color: string,
  label: string
): void {
  root.replaceChildren(buildBusPin(color, label));
}

export function createUserMarkerElement(): HTMLDivElement {
  const root = createElement("div", "map-marker map-marker-user");
  root.appendChild(createElement("div", "user-marker"));
  return root;
}

export function createTrafficIncidentElement(
  description: string,
  isRoadClosed: boolean
): HTMLDivElement {
  const root = createElement("div", "map-marker map-marker-incident");
  const body = createElement(
    "div",
    `traffic-incident-marker${isRoadClosed ? " road-closed" : ""}`
  );
  body.title = description;
  const icon = createSvg("svg", { width: "24", height: "24", viewBox: "0 0 24 24", fill: "none" });
  icon.appendChild(
    createSvg("polygon", {
      points: "12,2 22,20 2,20",
      fill: isRoadClosed ? "#EF4444" : "#F59E0B",
      stroke: "white",
      "stroke-width": "1.5",
    })
  );
  const text = createSvg("text", {
    x: "12",
    y: "17",
    "text-anchor": "middle",
    "font-size": "12",
    "font-weight": "900",
    fill: "white",
  });
  text.textContent = "!";
  icon.appendChild(text);
  body.appendChild(icon);
  root.appendChild(body);
  return root;
}

export function createCameraMarkerElement(title: string): HTMLDivElement {
  const root = createElement("div", "map-marker map-marker-camera");
  const body = createElement("div", "traffic-camera-marker");
  body.title = title;
  const icon = createSvg("svg", {
    width: "28",
    height: "36",
    viewBox: "0 0 28 36",
    fill: "none",
  });
  icon.appendChild(
    createSvg("rect", {
      x: "2",
      y: "2",
      width: "24",
      height: "18",
      rx: "3",
      fill: "#1e40af",
      stroke: "white",
      "stroke-width": "1.5",
    })
  );
  icon.appendChild(createSvg("circle", { cx: "14", cy: "11", r: "3", fill: "#60a5fa" }));
  icon.appendChild(createSvg("circle", { cx: "14", cy: "11", r: "1.5", fill: "#1e3a8a" }));
  icon.appendChild(
    createSvg("rect", { x: "9", y: "20", width: "10", height: "4", rx: "1", fill: "#1e40af" })
  );
  icon.appendChild(
    createSvg("rect", { x: "12", y: "24", width: "4", height: "8", rx: "1", fill: "#1e40af" })
  );
  icon.appendChild(
    createSvg("rect", { x: "8", y: "32", width: "12", height: "2", rx: "1", fill: "#374151" })
  );
  body.appendChild(icon);
  root.appendChild(body);
  return root;
}
