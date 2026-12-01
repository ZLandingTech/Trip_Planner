import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import Itinerary from './Itinerary';
import type { TripPlan } from '../types';

const plan: TripPlan = {
  city: '北京',
  start_date: '2026-12-01',
  end_date: '2026-12-02',
  days: 2,
  nights: 1,
  day_plans: [
    {
      date: '2026-12-01',
      day_index: 0,
      description: '中轴线一日',
      transportation: '公共交通',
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
          description: '明清皇家宫殿',
          category: '历史文化',
          rating: 4.8,
        },
      ],
      meals: [
        { type: 'breakfast', name: '早餐铺', cost: 20, address: '人民广场附近', description: '小笼包和豆浆' },
        { type: 'lunch', name: '午餐', cost: 50 },
        { type: 'dinner', name: '晚餐', cost: 30 },
      ],
      budget: { tickets: 60, meals: 100, transport: 20, hotels: 0, total: 180 },
    },
    {
      date: '2026-12-02',
      day_index: 1,
      description: '天坛一日',
      transportation: '公共交通',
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
          description: '古代祭天建筑群',
          category: '历史文化',
          rating: 4.6,
        },
      ],
      meals: [
        { type: 'breakfast', name: '早餐', cost: 10 },
        { type: 'lunch', name: '午餐', cost: 20 },
        { type: 'dinner', name: '晚餐', cost: 20 },
      ],
      budget: { tickets: 30, meals: 50, transport: 10, hotels: 0, total: 90 },
    },
  ],
  total_budget: { tickets: 90, meals: 150, transport: 30, hotels: 0, total: 270 },
  hotel: null,
  weather_info: [],
  overall_suggestions: '',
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

  it('renders ticket price, category, rating and meals', () => {
    const { container } = render(
      <Itinerary plan={plan} activeDay={null} onDayClick={() => undefined} />,
    );

    expect(container.textContent).toContain('故宫博物院');
    expect(container.textContent).toContain('¥60');
    expect(container.textContent).toContain('历史文化');
    expect(container.textContent).toContain('参考评分 4.8');
    expect(container.textContent).toContain('中轴线一日');
    expect(container.textContent).toContain('交通：公共交通');
    expect(container.textContent).toContain('早餐：早餐铺');
    expect(container.textContent).toContain('地址：人民广场附近');
    expect(container.textContent).toContain('小笼包和豆浆');
  });

  it('disables removing the last attraction in a day', () => {
    const onRemove = vi.fn();
    const { container } = render(
      <Itinerary
        plan={plan}
        activeDay={null}
        onDayClick={() => undefined}
        onRemove={onRemove}
      />,
    );

    const buttons = container.querySelectorAll<HTMLButtonElement>('.remove-attraction');
    expect(buttons).toHaveLength(2);
    expect(buttons[0].disabled).toBe(true);

    fireEvent.click(buttons[0]);
    expect(onRemove).not.toHaveBeenCalled();
  });
});
