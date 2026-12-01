import type { TripPlan } from '../types';

interface Props {
  plan: TripPlan;
}

export default function BudgetPanel({ plan }: Props) {
  const budget = plan.total_budget;

  return (
    <div className="budget-panel">
      <div className="budget-row">
        <span>门票</span>
        <span>¥{budget.tickets}</span>
      </div>
      <div className="budget-row">
        <span>餐饮</span>
        <span>¥{budget.meals}</span>
      </div>
      <div className="budget-row">
        <span>市内交通</span>
        <span>¥{budget.transport}</span>
      </div>
      <div className="budget-row">
        <span>住宿</span>
        <span>¥{budget.hotels}</span>
      </div>
      <div className="budget-row budget-total">
        <span>总预算</span>
        <span>¥{budget.total}</span>
      </div>
    </div>
  );
}
