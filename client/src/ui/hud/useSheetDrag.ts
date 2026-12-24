import { useCallback, useRef, useState } from "react";
import {
  SHEET_DETENTS,
  clampSheetHeight,
  detentHeightPx,
  resolveSnap,
  type SheetDetent,
  type SheetMetrics,
} from "@/domain/detents";

interface UseSheetDragOptions {
  detent: SheetDetent;
  onDetentChange: (detent: SheetDetent) => void;
  metrics: SheetMetrics;
}

interface DragState {
  pointerId: number;
  startY: number;
  startHeight: number;
  lastY: number;
  lastTime: number;
  velocity: number;
  height: number;
}

export function useSheetDrag({ detent, onDetentChange, metrics }: UseSheetDragOptions) {
  const [dragHeight, setDragHeight] = useState<number | null>(null);
  const dragRef = useRef<DragState | null>(null);

  const onPointerDown = useCallback((event: React.PointerEvent<HTMLElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const startHeight = detentHeightPx(detent, metrics);
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startHeight,
      lastY: event.clientY,
      lastTime: event.timeStamp,
      velocity: 0,
      height: startHeight,
    };
    setDragHeight(startHeight);
  }, [detent, metrics]);

  const onPointerMove = useCallback((event: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    drag.height = applyDragMove(drag, event, metrics);
    setDragHeight(drag.height);
  }, [metrics]);

  const finish = useCallback((event: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragHeight(null);
    if (Math.abs(event.clientY - drag.startY) <= 3 && Math.abs(drag.velocity) < 0.05) return;
    onDetentChange(resolveSnap({ detent, heightPx: drag.height, velocity: drag.velocity, ...metrics }));
  }, [detent, metrics, onDetentChange]);

  const onKeyDown = useCallback((event: React.KeyboardEvent<HTMLElement>) => {
    const next = nextDetentForKey(detent, event.key);
    if (!next) return;
    event.preventDefault();
    onDetentChange(next);
  }, [detent, onDetentChange]);

  return {
    height: dragHeight ?? detentHeightPx(detent, metrics),
    dragging: dragHeight !== null,
    handleProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finish,
      onPointerCancel: finish,
      onKeyDown,
    },
  };
}

function applyDragMove(
  drag: DragState,
  event: React.PointerEvent<HTMLElement>,
  metrics: SheetMetrics
): number {
  const nextHeight = clampSheetHeight(drag.startHeight + (drag.startY - event.clientY), metrics);
  const dt = event.timeStamp - drag.lastTime;
  if (dt > 0) {
    const instant = (drag.lastY - event.clientY) / dt;
    drag.velocity = drag.velocity * 0.6 + instant * 0.4;
    drag.lastY = event.clientY;
    drag.lastTime = event.timeStamp;
  }
  return nextHeight;
}

function nextDetentForKey(detent: SheetDetent, key: string): SheetDetent | null {
  const index = SHEET_DETENTS.indexOf(detent);
  if (key === "ArrowUp") return SHEET_DETENTS[Math.min(SHEET_DETENTS.length - 1, index + 1)];
  if (key === "ArrowDown") return SHEET_DETENTS[Math.max(0, index - 1)];
  if (key === "Home") return SHEET_DETENTS[0];
  if (key === "End") return SHEET_DETENTS[SHEET_DETENTS.length - 1];
  return null;
}
