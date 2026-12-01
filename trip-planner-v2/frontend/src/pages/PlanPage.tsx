import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Alert, App, Button, Select, Skeleton, Typography } from 'antd';
import BudgetPanel from '../components/BudgetPanel';
import HotelCard from '../components/HotelCard';
import Itinerary from '../components/Itinerary';
import WeatherPanel from '../components/WeatherPanel';
import { usePlan } from '../hooks/usePlan';
import { useExportImage } from '../hooks/useExportImage';
import { clearActiveJob, getActiveJob } from '../utils/activeJob';
import { savePlan } from '../storage/plans';
import {
  addAttractionToPlan,
  removeAttractionFromPlan,
  reorderAttractions,
} from '../utils/plan';
import type { Attraction, PlanRecord } from '../types';

type SaveStatus = 'saved' | 'saving' | 'error';

const MapView = lazy(() => import('../components/MapView'));

const saveStatusLabel: Record<SaveStatus, string> = {
  saved: '已保存',
  saving: '保存中',
  error: '保存失败',
};

export default function PlanPage() {
  const { planId } = useParams<{ planId: string }>();
  const navigate = useNavigate();
  const { message } = App.useApp();
  const { record, loading, error, errorMessage, reload } = usePlan(planId);
  const { status: exportStatus, error: exportError, exportImage } = useExportImage();
  const [local, setLocal] = useState<PlanRecord | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [saveError, setSaveError] = useState('');
  const [selectedDay, setSelectedDay] = useState(0);
  const [adding, setAdding] = useState(false);
  const [activeDay, setActiveDay] = useState<number | null>(null);
  const saveSeq = useRef(0);

  useEffect(() => {
    if (getActiveJob()?.jobId === planId) {
      clearActiveJob();
    }
  }, [planId]);

  useEffect(() => {
    if (!record) {
      return;
    }
    setLocal(record);
    setSaveStatus('saved');
    setSaveError('');
  }, [record]);

  const plan = local?.plan ?? null;
  const candidates = local?.candidates ?? [];
  const plannedIds = useMemo(
    () =>
      new Set(
        plan?.day_plans.flatMap((day) => day.attractions.map((item) => item.poi_id)) ?? [],
      ),
    [plan],
  );

  const persist = async (next: PlanRecord) => {
    const seq = ++saveSeq.current;
    setLocal(next);
    setSaveStatus('saving');
    setSaveError('');
    try {
      await savePlan(next);
      if (seq === saveSeq.current) {
        setSaveStatus('saved');
      }
    } catch (saveFailure) {
      if (seq === saveSeq.current) {
        setSaveStatus('error');
        setSaveError(saveFailure instanceof Error ? saveFailure.message : '方案保存失败');
      }
    }
  };

  const handleSaveRetry = () => {
    if (local) {
      void persist({ ...local, updated_at: Date.now() });
    }
  };

  const handleAdd = (attraction: Attraction) => {
    if (!local || !plan) {
      return;
    }
    if (plannedIds.has(attraction.poi_id)) {
      message.warning('这个景点已经在行程里了');
      return;
    }

    const nextPlan = addAttractionToPlan(plan, attraction, selectedDay);
    if (nextPlan === plan) {
      message.warning('这个景点已经在行程里了');
      return;
    }
    void persist({ ...local, plan: nextPlan, updated_at: Date.now() });
    setAdding(false);
    message.success(`已加入 Day ${selectedDay + 1}`);
  };

  const handleRemove = (attraction: Attraction, dayIndex: number) => {
    if (!local || !plan) {
      return;
    }
    const targetDay = plan.day_plans.find((day) => day.day_index === dayIndex);
    if (!targetDay || targetDay.attractions.length <= 1) {
      message.warning('每天至少保留 1 个景点');
      return;
    }

    const nextPlan = removeAttractionFromPlan(plan, attraction.poi_id, dayIndex);
    if (nextPlan === plan) {
      message.warning('每天至少保留 1 个景点');
      return;
    }
    void persist({ ...local, plan: nextPlan, updated_at: Date.now() });
    message.success('已从行程移除');
  };

  const handleReorder = (dayIndex: number, fromIndex: number, toIndex: number) => {
    if (!local || !plan) {
      return;
    }
    const nextPlan = reorderAttractions(plan, dayIndex, fromIndex, toIndex);
    if (nextPlan !== plan) {
      void persist({ ...local, plan: nextPlan, updated_at: Date.now() });
    }
  };

  const handleDayClick = (dayIndex: number) => {
    setActiveDay((current) => (current === dayIndex ? null : dayIndex));
  };

  const handleExport = async () => {
    if (!local) {
      return;
    }
    const exported = await exportImage(local);
    if (exported) {
      message.success('图片已生成，开始下载');
    }
  };

  if (loading || (!error && !local)) {
    return (
      <div className="trip-page">
        <header className="app-header">
          <Typography.Title level={4} style={{ margin: 0 }}>
            方案详情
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

  if (error) {
    const title =
      error === 'not_found'
        ? '方案不存在或已被删除'
        : error === 'incompatible'
          ? '方案数据不兼容'
          : '无法读取本地方案';
    return (
      <div className="trip-page">
        <div className="page-message">
          <Alert type="error" showIcon message={title} description={errorMessage} />
          <div className="page-message-actions">
            <Button onClick={() => navigate('/plans')}>返回我的方案</Button>
            {error === 'storage' && <Button onClick={() => void reload()}>重试</Button>}
          </div>
        </div>
      </div>
    );
  }

  if (!local || !plan) {
    return null;
  }

  return (
    <div className="trip-page">
      <header className="app-header">
        <div>
          <Typography.Title level={4} style={{ margin: 0 }}>
            {local.title}
          </Typography.Title>
          <span className="muted">
            {plan.start_date} 至 {plan.end_date} · 行程编号{' '}
            {local.id.slice(0, 8).toUpperCase()}
          </span>
        </div>
        <div className="plan-header-side">
          <span className={`save-status ${saveStatus}`}>{saveStatusLabel[saveStatus]}</span>
          <span className="header-budget">总预算 ¥{plan.total_budget.total}</span>
          <Button
            type="primary"
            size="small"
            loading={exportStatus === 'generating'}
            onClick={() => void handleExport()}
          >
            {exportStatus === 'generating' ? '生成中' : '导出图片'}
          </Button>
        </div>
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
        </div>

        <aside className="trip-panel">
          {exportStatus === 'error' && (
            <Alert
              type="error"
              showIcon
              message="导出图片失败"
              description={exportError}
              action={
                <Button size="small" onClick={() => void handleExport()}>
                  重试
                </Button>
              }
            />
          )}

          {saveStatus === 'error' && (
            <Alert
              type="error"
              showIcon
              message="方案保存失败"
              description={saveError}
              action={
                <Button size="small" onClick={handleSaveRetry}>
                  重试
                </Button>
              }
            />
          )}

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
          <Itinerary
            plan={plan}
            activeDay={activeDay}
            onDayClick={handleDayClick}
            onRemove={handleRemove}
            onReorder={handleReorder}
          />
          <BudgetPanel plan={plan} />
        </aside>
      </main>
    </div>
  );
}
