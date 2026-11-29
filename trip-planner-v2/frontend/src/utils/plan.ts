import type { Attraction, DayPlan, TripPlan } from '../types';

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

export function recalculateDay(day: DayPlan): DayPlan {
  const tickets = sum(day.attractions.map((item) => item.ticket_price ?? 0));
  const meals = sum(day.meals.map((meal) => meal.cost));
  const transport = day.budget.transport;
  return {
    ...day,
    budget: {
      tickets,
      meals,
      transport,
      total: tickets + meals + transport,
    },
  };
}

export function recalculatePlan(plan: TripPlan): TripPlan {
  const dayPlans = plan.day_plans.map(recalculateDay);
  const totalBudget = dayPlans.reduce(
    (total, day) => ({
      tickets: total.tickets + day.budget.tickets,
      meals: total.meals + day.budget.meals,
      transport: total.transport + day.budget.transport,
      total: total.total + day.budget.total,
    }),
    { tickets: 0, meals: 0, transport: 0, total: 0 },
  );
  return { ...plan, day_plans: dayPlans, total_budget: totalBudget };
}

export function addAttractionToPlan(
  plan: TripPlan,
  attraction: Attraction,
  dayIndex: number,
): TripPlan {
  const alreadyPlanned = plan.day_plans.some((day) =>
    day.attractions.some((item) => item.poi_id === attraction.poi_id),
  );
  if (alreadyPlanned) {
    return plan;
  }

  const dayPlans = plan.day_plans.map((day) => {
    if (day.day_index !== dayIndex) {
      return day;
    }
    return recalculateDay({
      ...day,
      attractions: [...day.attractions, attraction],
    });
  });

  return recalculatePlan({ ...plan, day_plans: dayPlans });
}

export function removeAttractionFromPlan(
  plan: TripPlan,
  poiId: string,
  dayIndex: number,
): TripPlan {
  const dayPlans = plan.day_plans.map((day) => {
    if (day.day_index !== dayIndex) {
      return day;
    }
    return recalculateDay({
      ...day,
      attractions: day.attractions.filter((item) => item.poi_id !== poiId),
    });
  });
  return recalculatePlan({ ...plan, day_plans: dayPlans });
}
