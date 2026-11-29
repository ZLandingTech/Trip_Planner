import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import Itinerary from './Itinerary';
import type { TripPlan } from '../types';

const plan: TripPlan = {
  city: '北京',
  days: 2,
  day_plans: [
    {
      date: '2026-12-01',
      day_index: 0,
      attractions: [
        {
          poi_id: 'a',
          name: '故宫博物院',
          address: '北京',
          lng: 116.397,
          lat: 39.918,
          ticket_price: 60,
          reservation: 'recommended',
          duration_minutes: 180,
          highlight: '中轴线',
        },
      ],
      meals: [
        { type: 'breakfast', name: '早餐', cost: 20 },
        { type: 'lunch', name: '午餐', cost: 50 },
        { type: 'dinner', name: '晚餐', cost: 30 },
      ],
      budget: { tickets: 60, meals: 100, transport: 20, total: 180 },
    },
    {
      date: '2026-12-02',
      day_index: 1,
      attractions: [
        {
          poi_id: 'b',
          name: '天坛公园',
          address: '北京',
          lng: 116.41,
          lat: 39.88,
          ticket_price: 30,
          reservation: 'recommended',
          duration_minutes: 120,
          highlight: null,
        },
      ],
      meals: [
        { type: 'breakfast', name: '早餐', cost: 10 },
        { type: 'lunch', name: '午餐', cost: 20 },
        { type: 'dinner', name: '晚餐', cost: 20 },
      ],
      budget: { tickets: 30, meals: 50, transport: 10, total: 90 },
    },
  ],
  total_budget: { tickets: 90, meals: 150, transport: 30, total: 270 },
};

describe('Itinerary', () => {
  it('calls onDayClick when a day is clicked', () => {
    const onClick = vi.fn();
    const { container } = render(
      <Itinerary plan={plan} activeDay={null} onDayClick={onClick} />,
    );

    const blocks = container.querySelectorAll('.day-block');
    fireEvent.click(blocks[0]);

    expect(onClick).toHaveBeenCalledWith(0);
  });

  it('marks the active day', () => {
    const { container } = render(
      <Itinerary plan={plan} activeDay={1} onDayClick={() => undefined} />,
    );

    expect(container.querySelectorAll('.day-block')[1].className).toContain('active');
  });

  it('renders ticket price and meals', () => {
    const { container } = render(
      <Itinerary plan={plan} activeDay={null} onDayClick={() => undefined} />,
    );

    expect(container.textContent).toContain('故宫博物院');
    expect(container.textContent).toContain('¥60');
    expect(container.textContent).toContain('早餐');
  });
});
