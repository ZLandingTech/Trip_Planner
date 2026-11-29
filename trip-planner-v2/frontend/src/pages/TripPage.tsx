import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Alert, App, Button, Layout, Select, Skeleton, Typography } from 'antd';
import BudgetPanel from '../components/BudgetPanel';
import CandidateList from '../components/CandidateList';
import Itinerary from '../components/Itinerary';
import MapView from '../components/MapView';
import StatusPill from '../components/StatusPill';
import WeatherPanel from '../components/WeatherPanel';
import { useRetryTrip, useTripJob } from '../hooks/useTripJob';
import { getErrorMessage } from '../services/api';
import { addAttractionToPlan, removeAttractionFromPlan } from '../utils/plan';
import type { Attraction, TripPlan } from '../types';

export default function TripPage() {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const { message } = App.useApp();
  const [timedOut, setTimedOut] = useState(false);
  const [plan, setPlan] = useState<TripPlan | null>(null);
  const [selectedDay, setSelectedDay] = useState(0);
  const [adding, setAdding] = useState(false);
  const [activeDay, setActiveDay] = useState<number | null>(null);

  const query = useTripJob(jobId, timedOut);
  const retry = useRetryTrip();

  useEffect(() => {
    const timer = window.setTimeout(() => setTimedOut(true), 300000);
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
      <Layout style={{ minHeight: '100vh', padding: 24 }}>
        <Alert type="error" showIcon message="缺少任务号" />
      </Layout>
    );
  }

  if (query.isLoading) {
    return (
      <Layout className="trip-page">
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
      </Layout>
    );
  }

  if (query.isError) {
    return (
      <Layout style={{ minHeight: '100vh', padding: 24 }}>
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
      </Layout>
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
    <Layout className="trip-page">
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
          <MapView
            candidates={candidates}
            plan={plan}
            adding={adding}
            focusDay={activeDay}
            onAdd={handleAdd}
            onRemove={handleRemove}
          />
          <StatusPill
            status={job.status}
            progress={job.progress}
            candidateCount={candidates.length}
          />
        </div>

        <aside className="trip-panel">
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
              message="生成时间超过 5 分钟"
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
    </Layout>
  );
}
