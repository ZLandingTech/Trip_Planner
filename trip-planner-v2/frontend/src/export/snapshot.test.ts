import { describe, expect, it } from 'vitest';
import type { Attraction, TripPlan } from '../types';
import { dayColors } from '../theme';
import { buildSnapshotPayload } from './snapshot';
import type { MapView } from './mapView';

const view: MapView = {
  center: { lng: 121.47, lat: 31.23 },
  zoom: 12,
  width: 528,
  height: 280,
  scale: 2,
};

const attraction = (poiId: string, lng: number, lat: number): Attraction => ({
  poi_id: poiId,
  name: poiId,
  address: '上海',
  lng,
  lat,
  ticket_price: 0,
  reservation: 'unknown',
  duration_minutes: 60,
  highlight: null,
  description: null,
  category: null,
  rating: null,
});

const plan: TripPlan = {
  city: '上海',
  start_date: '2026-12-01',
  end_date: '2026-12-02',
  days: 2,
  nights: 1,
  day_plans: [
    {
      date: '2026-12-01',
      day_index: 0,
      description: '',
      transportation: '公共交通',
      attractions: [attraction('a', 121.47, 31.23), attraction('b', 121.48, 31.24)],
      meals: [],
      budget: { tickets: 0, meals: 0, transport: 0, hotels: 0, total: 0 },
    },
    {
      date: '2026-12-02',
      day_index: 1,
      description: '',
      transportation: '公共交通',
      attractions: [attraction('c', 121.49, 31.25)],
      meals: [],
      budget: { tickets: 0, meals: 0, transport: 0, hotels: 0, total: 0 },
    },
  ],
  total_budget: { tickets: 0, meals: 0, transport: 0, hotels: 0, total: 0 },
  hotel: {
    poi_id: 'h1',
    name: '酒店',
    address: '上海',
    lng: 121.5,
    lat: 31.26,
    price_range: '',
    rating: null,
    distance: '',
    hotel_type: '',
    estimated_cost: 300,
  },
  weather_info: [],
  overall_suggestions: '',
};

describe('map snapshot payload', () => {
  it('builds markers and paths per day and a hotel marker', () => {
    const payload = buildSnapshotPayload(plan, view);

    expect(payload.center).toEqual(view.center);
    expect(payload.zoom).toBe(12);
    expect(payload.width).toBe(528);
    expect(payload.height).toBe(280);
    expect(payload.scale).toBe(2);
    expect(payload.markers).toHaveLength(4);
    expect(payload.paths).toHaveLength(1);

    expect(payload.markers[0]).toEqual({
      lng: 121.47,
      lat: 31.23,
      color: `0x${dayColors[0].slice(1).toUpperCase()}`,
      label: '1',
    });
    expect(payload.markers[3]).toEqual({
      lng: 121.5,
      lat: 31.26,
      color: '0x1B2421',
      label: 'H',
    });
    expect(payload.paths[0].points).toHaveLength(2);
  });

  it('keeps a single point as a marker without a path', () => {
    const singleDayPlan: TripPlan = {
      ...plan,
      days: 1,
      nights: 0,
      hotel: null,
      day_plans: [plan.day_plans[1]],
    };

    const payload = buildSnapshotPayload(singleDayPlan, view);

    expect(payload.markers).toHaveLength(1);
    expect(payload.paths).toHaveLength(0);
  });
});
