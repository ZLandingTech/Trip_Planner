import { describe, expect, it } from 'vitest';
import {
  addAttractionToPlan,
  recalculatePlan,
  removeAttractionFromPlan,
  reorderAttractions,
} from './plan';
import type { Attraction, DayPlan, TripPlan } from '../types';

const attractionA: Attraction = {
  poi_id: 'a',
  name: '故宫博物院',
  address: '北京',
  lng: 116.397,
  lat: 39.918,
  ticket_price: 60,
  reservation: 'recommended',
  duration_minutes: 180,
  highlight: '中轴线',
  description: '明清皇家宫殿',
  category: '历史文化',
  rating: 4.8,
};

const attractionB: Attraction = {
  poi_id: 'b',
  name: '天坛公园',
  address: '北京',
  lng: 116.41,
  lat: 39.88,
  ticket_price: 30,
  reservation: 'recommended',
  duration_minutes: 120,
  highlight: null,
  description: '古代祭天建筑群',
  category: '历史文化',
  rating: 4.6,
};

const attractionC: Attraction = {
  poi_id: 'c',
  name: '景山公园',
  address: '北京',
  lng: 116.396,
  lat: 39.925,
  ticket_price: 15,
  reservation: 'not_required',
  duration_minutes: 60,
  highlight: null,
  description: null,
  category: '自然风光',
  rating: 4.5,
};

const day1: DayPlan = {
  date: '2026-12-01',
  day_index: 0,
  description: '中轴线一日',
  transportation: '公共交通',
  attractions: [attractionA],
  meals: [
    { type: 'breakfast', name: '早餐', cost: 20 },
    { type: 'lunch', name: '午餐', cost: 50 },
    { type: 'dinner', name: '晚餐', cost: 30 },
  ],
  budget: { tickets: 60, meals: 100, transport: 20, hotels: 0, total: 180 },
};

const day2: DayPlan = {
  date: '2026-12-02',
  day_index: 1,
  description: '天坛一日',
  transportation: '公共交通',
  attractions: [attractionB],
  meals: [
    { type: 'breakfast', name: '早餐', cost: 10 },
    { type: 'lunch', name: '午餐', cost: 20 },
    { type: 'dinner', name: '晚餐', cost: 20 },
  ],
  budget: { tickets: 30, meals: 50, transport: 10, hotels: 0, total: 90 },
};

const plan: TripPlan = {
  city: '北京',
  start_date: '2026-12-01',
  end_date: '2026-12-02',
  days: 2,
  nights: 1,
  day_plans: [day1, day2],
  total_budget: { tickets: 90, meals: 150, transport: 30, hotels: 0, total: 270 },
  hotel: null,
  weather_info: [],
  overall_suggestions: '',
};

describe('plan utils', () => {
  it('adds an attraction and recalculates budgets', () => {
    const next = addAttractionToPlan(plan, attractionC, 0);

    expect(next.day_plans[0].attractions).toHaveLength(2);
    expect(next.day_plans[0].budget.tickets).toBe(75);
    expect(next.day_plans[0].budget.total).toBe(195);
    expect(next.total_budget.total).toBe(285);
  });

  it('does not add a duplicate attraction', () => {
    const next = addAttractionToPlan(plan, attractionA, 0);

    expect(next).toEqual(plan);
  });

  it('keeps the last attraction in a day', () => {
    const next = removeAttractionFromPlan(plan, 'a', 0);

    expect(next).toEqual(plan);
    expect(next.day_plans[0].attractions).toHaveLength(1);
  });

  it('removes an attraction when the day has more than one', () => {
    const withTwo = addAttractionToPlan(plan, attractionC, 0);
    const next = removeAttractionFromPlan(withTwo, 'a', 0);

    expect(next.day_plans[0].attractions).toHaveLength(1);
    expect(next.day_plans[0].attractions[0].poi_id).toBe('c');
    expect(next.day_plans[0].budget.tickets).toBe(15);
    expect(next.day_plans[0].budget.total).toBe(135);
    expect(next.total_budget.total).toBe(225);
  });

  it('reorders attractions within a day without changing the budget', () => {
    const withTwo = addAttractionToPlan(plan, attractionC, 0);
    const next = reorderAttractions(withTwo, 0, 0, 1);

    expect(next.day_plans[0].attractions.map((item) => item.poi_id)).toEqual(['c', 'a']);
    expect(next.day_plans[0].budget).toEqual(withTwo.day_plans[0].budget);
    expect(next.total_budget).toEqual(withTwo.total_budget);
  });

  it('ignores invalid reorder indexes', () => {
    const withTwo = addAttractionToPlan(plan, attractionC, 0);

    expect(reorderAttractions(withTwo, 0, 0, 5)).toBe(withTwo);
    expect(reorderAttractions(withTwo, 2, 0, 1)).toBe(withTwo);
  });

  it('recalculates a plan consistently', () => {
    const next = recalculatePlan(plan);

    expect(next.total_budget).toEqual({
      tickets: 90,
      meals: 150,
      transport: 30,
      hotels: 0,
      total: 270,
    });
  });

  it('keeps hotel budget when recalculating after adding an attraction', () => {
    const withHotel: TripPlan = {
      ...plan,
      day_plans: [
        { ...day1, budget: { ...day1.budget, hotels: 200, total: 380 } },
        day2,
      ],
      total_budget: { tickets: 90, meals: 150, transport: 30, hotels: 200, total: 470 },
      hotel: {
        poi_id: 'h1',
        name: '北京饭店',
        address: '东城区',
        lng: 116.407,
        lat: 39.918,
        price_range: '300-500',
        rating: 4.6,
        distance: '',
        hotel_type: '舒适型酒店',
        estimated_cost: 200,
      },
    };

    const next = addAttractionToPlan(withHotel, attractionC, 0);

    expect(next.day_plans[0].budget.hotels).toBe(200);
    expect(next.total_budget.hotels).toBe(200);
    expect(next.total_budget.total).toBe(485);
  });
});
