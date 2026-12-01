import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Alert, App, Button, Select, Skeleton, Typography } from 'antd';
import BudgetPanel from '../components/BudgetPanel';
import CandidateList from '../components/CandidateList';
import HotelCard from '../components/HotelCard';
import Itinerary from '../components/Itinerary';
import StatusPill from '../components/StatusPill';
import WeatherPanel from '../components/WeatherPanel';
import { useRetryTrip, useTripJob } from '../hooks/useTripJob';
import { getErrorMessage } from '../services/api';
import { createPlanIfAbsent } from '../storage/plans';
import { clearActiveJob } from '../utils/activeJob';
import { addAttractionToPlan, removeAttractionFromPlan } from '../utils/plan';
import { defaultPlanTitle } from '../utils/planTitle';
import type { Attraction, PlanRecord, TripPlan } from '../types';

const MapView = lazy(() => import('../components/MapView'));

function buildPlanRecord(
  id: string,
  plan: TripPlan,
  candidates: Attraction[],
): PlanRecord {
  const now = Date.now();
  return {
    id,
    schema_version: 1,
    title: defaultPlanTitle(plan),
    created_at: now,
    updated_at: now,
    candidates,
    plan,
  };
}

export default function TripPage() {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const { message } = App.useApp();
  const [timedOut, setTimedOut] = useState(false);
  const [plan, setPlan] = useState<TripPlan | null>(null);
  const [selectedDay, setSelectedDay] = useState(0);
  const [adding, setAdding] = useState(false);
  const [activeDay, setActiveDay] = useState<number | null>(null);
  const [saveError, setSaveError] = useState('');
  const saveAttemptedRef = useRef<string | null>(null);

  const query = useTripJob(jobId, timedOut);
  const retry = useRetryTrip();

  const saveAndOpen = useCallback(
    async (planToSave: TripPlan, candidatesToSave: Attraction[]) => {
      if (!jobId) {
        return;
      }
      setSaveError('');
      try {
        const record = await createPlanIfAbsent(
          buildPlanRecord(jobId, planToSave, candidatesToSave),
        );
        clearActiveJob();
        navigate(`/plans/${record.id}`, { replace: true });
      } catch (error) {
        saveAttemptedRef.current = null;
        setSaveError(error instanceof Error ? error.message : '方案保存失败');
      }
    },
    [jobId, navigate],
  );

  useEffect(() => {
    const data = query.data;
    if (!jobId || !data || data.status !== 'done' || !data.plan) {
      return;
    }
    if (saveAttemptedRef.current === jobId) {
      return;
    }
    saveAttemptedRef.current = jobId;
    void saveAndOpen(data.plan, data.candidates);
  }, [jobId, query.data, saveAndOpen]);

  const handleSaveRetry = () => {
    const data = query.data;
    if (data?.status === 'done' && data.plan) {
      void saveAndOpen(data.plan, data.candidates);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => setTimedOut(true), 600000);
    return () => window.clearTimeout(timer);
  }, [jobId]);

  useEffect(() => {
    if (query.data?.status === 'done' && query.data.plan) {
      setPlan(query.data.plan);
    }
    if (query.data?.status !== 'done') {
      setPlan(null);
      setActiveDay(null);
    }
  }, [query.data?.status, query.data?.plan]);

  const candidates = query.data?.candidates ?? [];
  const plannedIds = useMemo(
    () =>
      new Set(
        plan?.day_plans.flatMap((day) => day.attractions.map((item) => item.poi_id)) ?? [],
      ),
    [plan],
  );

  const handleAdd = (attraction: Attraction) => {
    if (!plan) {
      return;
    }
    if (plannedIds.has(attraction.poi_id)) {
      message.warning('这个景点已经在行程里了');
      return;
    }
    setPlan(addAttractionToPlan(plan, attraction, selectedDay));
    setAdding(false);
    message.success(`已加入 Day ${selectedDay + 1}`);
  };

  const handleRemove = (attraction: Attraction, dayIndex: number) => {
    if (!plan) {
      return;
    }
    const targetDay = plan.day_plans.find((day) => day.day_index === dayIndex);
    if (!targetDay || targetDay.attractions.length <= 1) {
      message.warning('每天至少保留 1 个景点');
      return;
    }
    setPlan(removeAttractionFromPlan(plan, attraction.poi_id, dayIndex));
    message.success('已从行程移除');
  };

  const handleDayClick = (dayIndex: number) => {
    setActiveDay((current) => (current === dayIndex ? null : dayIndex));
  };

  const handleRetry = async () => {
    if (!jobId) {
      return;
    }
    setTimedOut(false);
    setPlan(null);
    try {
      await retry.mutateAsync(jobId);
      await query.refetch();
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  if (!jobId) {
    return (
      <div className="trip-page">
        <div className="page-message">
          <Alert type="error" showIcon message="缺少任务号" />
        </div>
      </div>
    );
  }

  if (query.isLoading) {
    return (
      <div className="trip-page">
        <header className="app-header">
          <Typography.Title level={4} style={{ margin: 0 }}>
            旅行规划
          </Typography.Title>
        </header>
        <main className="trip-layout">
          <div className="map-placeholder">
            <Skeleton active paragraph={{ rows: 6 }} />
          </div>
          <aside className="trip-panel">
            <Skeleton active paragraph={{ rows: 8 }} />
          </aside>
        </main>
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="trip-page">
        <div className="page-message">
          <Alert
            type="error"
            showIcon
            message="无法获取任务状态"
            description={getErrorMessage(query.error)}
            action={
              <Button size="small" onClick={() => navigate('/')}>
                返回首页
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  const job = query.data;
  if (!job) {
    return null;
  }

  const showResult = job.status === 'done' && plan;
  const title = plan ? `${plan.city} · ${plan.days} 天 ${plan.nights} 晚` : '旅行规划';
  const subtitle = plan
    ? `${plan.start_date} 至 ${plan.end_date} · 行程编号 ${jobId.slice(0, 8).toUpperCase()}`
    : `行程编号 ${jobId.slice(0, 8).toUpperCase()}`;

  return (
    <div className="trip-page">
      <header className="app-header">
        <div>
          <Typography.Title level={4} style={{ margin: 0 }}>
            {title}
          </Typography.Title>
          <span className="muted" title="本次规划的唯一编号，可用于恢复任务">
            {subtitle}
          </span>
        </div>
        {plan && <span className="header-budget">总预算 ¥{plan.total_budget.total}</span>}
      </header>

      <main className="trip-layout">
        <div className="map-pane">
          <Suspense fallback={<div className="map-placeholder">地图加载中</div>}>
            <MapView
              candidates={candidates}
              plan={plan}
              adding={adding}
              focusDay={activeDay}
              onAdd={handleAdd}
              onRemove={handleRemove}
            />
          </Suspense>
          <StatusPill
            status={job.status}
            progress={job.progress}
            candidateCount={candidates.length}
          />
        </div>

        <aside className="trip-panel">
          {saveError && (
            <Alert
              type="error"
              showIcon
              message="方案保存失败"
              description={saveError}
              action={
                <Button size="small" onClick={handleSaveRetry}>
                  重试保存
                </Button>
              }
            />
          )}

          {job.status === 'failed' && job.error && (
            <Alert
              type="error"
              showIcon
              message="行程生成失败"
              description={job.error.message}
              action={
                <Button size="small" onClick={handleRetry} loading={retry.isPending}>
                  重新生成
                </Button>
              }
            />
          )}

          {timedOut && job.status !== 'done' && job.status !== 'failed' && (
            <Alert
              type="warning"
              showIcon
              message="生成时间超过 10 分钟"
              description="后端可能仍在处理，可以重新获取状态。"
              action={
                <Button
                  size="small"
                  onClick={() => {
                    setTimedOut(false);
                    query.refetch();
                  }}
                >
                  重新获取
                </Button>
              }
            />
          )}

          {!showResult && <CandidateList candidates={candidates} plannedIds={plannedIds} />}

          {showResult && plan && (
            <>
              <div className="info-box">
                <h3>总体建议</h3>
                <p style={{ margin: 0 }}>{plan.overall_suggestions || '暂无额外建议'}</p>
              </div>
              <WeatherPanel plan={plan} />
              <HotelCard plan={plan} />
              <div className="add-row">
                <span className="muted">添加景点：在地图上选择候选标记</span>
                <Select
                  size="small"
                  value={selectedDay}
                  onChange={setSelectedDay}
                  options={plan.day_plans.map((day) => ({
                    value: day.day_index,
                    label: `Day ${day.day_index + 1}`,
                  }))}
                />
                <Button
                  size="small"
                  type={adding ? 'primary' : 'default'}
                  onClick={() => setAdding((value) => !value)}
                >
                  {adding ? '取消添加' : '添加景点'}
                </Button>
              </div>
              <Itinerary plan={plan} activeDay={activeDay} onDayClick={handleDayClick} />
              <BudgetPanel plan={plan} />
            </>
          )}
        </aside>
      </main>
    </div>
  );
}
