import type { TripPlan } from '../types';
import { dayColors } from '../theme';
import type { MapView } from './mapView';
import type {
  MapSnapshotMarker,
  MapSnapshotPath,
  MapSnapshotPayload,
} from './types';

function toAmapColor(hex: string): string {
  return `0x${hex.replace('#', '').toUpperCase()}`;
}

export function buildSnapshotPayload(
  plan: TripPlan,
  view: MapView,
): MapSnapshotPayload {
  const markers: MapSnapshotMarker[] = [];
  const paths: MapSnapshotPath[] = [];

  for (const day of plan.day_plans) {
    const color = toAmapColor(dayColors[day.day_index % dayColors.length]);
    const label = String((day.day_index % 9) + 1);
    const points = day.attractions.map((attraction) => ({
      lng: attraction.lng,
      lat: attraction.lat,
    }));

    for (const point of points) {
      markers.push({ ...point, color, label });
    }
    if (points.length >= 2) {
      paths.push({ color, weight: 5, points });
    }
  }

  if (plan.hotel?.lng != null && plan.hotel.lat != null) {
    markers.push({
      lng: plan.hotel.lng,
      lat: plan.hotel.lat,
      color: '0x1B2421',
      label: 'H',
    });
  }

  return {
    width: view.width,
    height: view.height,
    scale: view.scale as 1 | 2,
    center: view.center,
    zoom: view.zoom,
    markers,
    paths,
  };
}
