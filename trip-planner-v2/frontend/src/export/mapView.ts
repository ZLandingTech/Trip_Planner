import type { TripPlan } from '../types';

export const MAP_WIDTH = 528;
export const MAP_HEIGHT = 280;
export const MAP_SCALE = 2;

const TILE_SIZE = 256;

export interface MapView {
  center: { lng: number; lat: number };
  zoom: number;
  width: number;
  height: number;
  scale: number;
}

export interface MapPixel {
  x: number;
  y: number;
}

export class ExportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExportError';
  }
}

function projectX(lng: number, zoom: number): number {
  return ((lng + 180) / 360) * TILE_SIZE * 2 ** zoom;
}

function projectY(lat: number, zoom: number): number {
  const sin = Math.sin((lat * Math.PI) / 180);
  return (
    (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) *
    TILE_SIZE *
    2 ** zoom
  );
}

function unprojectX(x: number, zoom: number): number {
  return (x / (TILE_SIZE * 2 ** zoom)) * 360 - 180;
}

function unprojectY(y: number, zoom: number): number {
  const n = Math.PI - (2 * Math.PI * y) / (TILE_SIZE * 2 ** zoom);
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

export function collectPlanPoints(plan: TripPlan): { lng: number; lat: number }[] {
  const points: { lng: number; lat: number }[] = [];
  for (const day of plan.day_plans) {
    for (const attraction of day.attractions) {
      points.push({ lng: attraction.lng, lat: attraction.lat });
    }
  }
  if (plan.hotel?.lng != null && plan.hotel.lat != null) {
    points.push({ lng: plan.hotel.lng, lat: plan.hotel.lat });
  }
  return points;
}

export function buildMapView(plan: TripPlan): MapView {
  const points = collectPlanPoints(plan);
  if (points.length === 0) {
    throw new ExportError('方案没有可用于导出的坐标');
  }

  const xs = points.map((point) => projectX(point.lng, 0));
  const ys = points.map((point) => projectY(point.lat, 0));
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const usableWidth = MAP_WIDTH - 48;
  const usableHeight = MAP_HEIGHT - 36;

  let zoom = 14;
  if (spanX > 0 || spanY > 0) {
    const fitX = spanX > 0 ? Math.log2(usableWidth / spanX) : Infinity;
    const fitY = spanY > 0 ? Math.log2(usableHeight / spanY) : Infinity;
    const fit = Math.min(fitX, fitY);
    if (Number.isFinite(fit)) {
      zoom = Math.floor(fit);
    }
  }
  zoom = Math.min(17, Math.max(3, zoom));

  return {
    center: {
      lng: unprojectX((minX + maxX) / 2, 0),
      lat: unprojectY((minY + maxY) / 2, 0),
    },
    zoom,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    scale: MAP_SCALE,
  };
}

export function projectPixel(
  point: { lng: number; lat: number },
  view: MapView,
): MapPixel {
  const centerX = projectX(view.center.lng, view.zoom);
  const centerY = projectY(view.center.lat, view.zoom);
  return {
    x: (projectX(point.lng, view.zoom) - centerX) * view.scale + (view.width * view.scale) / 2,
    y: (projectY(point.lat, view.zoom) - centerY) * view.scale + (view.height * view.scale) / 2,
  };
}
