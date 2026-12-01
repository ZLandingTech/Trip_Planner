import { describe, expect, it } from 'vitest';
import type { Attraction, TripPlan } from '../types';
import {
  buildMapView,
  collectPlanPoints,
  ExportError,
  MAP_HEIGHT,
  MAP_SCALE,
  MAP_WIDTH,
  projectPixel,
} from './mapView';

function attraction(poiId: string, lng: number, lat: number): Attraction {
  return {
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
  };
}

function planWith(
  days: { attractions: Attraction[] }[],
  hotel?: { lng: number; lat: number },
): TripPlan {
  return {
    city: '上海',
    start_date: '2026-12-01',
    end_date: '2026-12-02',
    days: days.length,
    nights: Math.max(0, days.length - 1),
    day_plans: days.map((day, index) => ({
      date: `2026-12-0${index + 1}`,
      day_index: index,
      description: '',
      transportation: '公共交通',
      attractions: day.attractions,
      meals: [],
      budget: { tickets: 0, meals: 0, transport: 0, hotels: 0, total: 0 },
    })),
    total_budget: { tickets: 0, meals: 0, transport: 0, hotels: 0, total: 0 },
    hotel: hotel
      ? {
          poi_id: 'h1',
          name: '酒店',
          address: '上海',
          lng: hotel.lng,
          lat: hotel.lat,
          price_range: '',
          rating: null,
          distance: '',
          hotel_type: '',
          estimated_cost: 300,
        }
      : null,
    weather_info: [],
    overall_suggestions: '',
  };
}

describe('map view', () => {
  it('collects attraction and hotel points', () => {
    const plan = planWith(
      [{ attractions: [attraction('a', 121.47, 31.23)] }],
      { lng: 121.49, lat: 31.24 },
    );

    expect(collectPlanPoints(plan)).toHaveLength(2);
  });

  it('builds a center and zoom that fits the points', () => {
    const plan = planWith([
      { attractions: [attraction('a', 121.47, 31.23), attraction('b', 121.5, 31.25)] },
    ]);

    const view = buildMapView(plan);

    expect(view.width).toBe(MAP_WIDTH);
    expect(view.height).toBe(MAP_HEIGHT);
    expect(view.scale).toBe(MAP_SCALE);
    expect(view.zoom).toBeGreaterThanOrEqual(3);
    expect(view.zoom).toBeLessThanOrEqual(17);
    expect(view.center.lng).toBeCloseTo(121.485, 3);
    expect(view.center.lat).toBeCloseTo(31.24, 3);
  });

  it('uses a default zoom for a single point', () => {
    const plan = planWith([{ attractions: [attraction('a', 121.47, 31.23)] }]);

    const view = buildMapView(plan);

    expect(view.zoom).toBe(14);
    expect(view.center.lng).toBeCloseTo(121.47, 4);
    expect(view.center.lat).toBeCloseTo(31.23, 4);
  });

  it('projects the center to the image center', () => {
    const plan = planWith([{ attractions: [attraction('a', 121.47, 31.23)] }]);
    const view = buildMapView(plan);

    const pixel = projectPixel(view.center, view);

    expect(pixel.x).toBeCloseTo((MAP_WIDTH * MAP_SCALE) / 2, 6);
    expect(pixel.y).toBeCloseTo((MAP_HEIGHT * MAP_SCALE) / 2, 6);
  });

  it('rejects a plan without coordinates', () => {
    const plan = planWith([{ attractions: [] }]);

    expect(() => buildMapView(plan)).toThrow(ExportError);
  });
});
