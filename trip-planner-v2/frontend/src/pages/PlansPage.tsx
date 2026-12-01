import { useState } from 'react';
import { Alert, App, Button, Input, Modal, Skeleton, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { usePlans } from '../hooks/usePlans';
import { copyPlan, deletePlan, renamePlan } from '../storage/plans';
import { validatePlanTitle } from '../utils/planTitle';
import type { PlanEntry, PlanRecord } from '../types';

function formatTime(timestamp: number): string {
  return dayjs(timestamp).format('MM-DD HH:mm');
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : '操作失败';
}

export default function PlansPage() {
  const navigate = useNavigate();
  const { message, modal } = App.useApp();
  const { entries, loading, error, reload } = usePlans();
  const [search, setSearch] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [renameTarget, setRenameTarget] = useState<PlanRecord | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renaming, setRenaming] = useState(false);

  const query = search.trim().toLowerCase();
  const filtered = entries.filter((entry) => {
    const title = entry.status === 'ok' ? entry.record.title : entry.title;
    return title.toLowerCase().includes(query);
  });

  const toggleExpanded = (id: string) => {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const openRename = (record: PlanRecord) => {
    setRenameTarget(record);
    setRenameValue(record.title);
  };

  const submitRename = async () => {
    if (!renameTarget) {
      return;
    }
    const titleError = validatePlanTitle(renameValue);
    if (titleError) {
      message.warning(titleError);
      return;
    }

    setRenaming(true);
    try {
      await renamePlan(renameTarget.id, renameValue);
      setRenameTarget(null);
      await reload();
      message.success('已重命名方案');
    } catch (renameError) {
      message.error(errorMessage(renameError));
    } finally {
      setRenaming(false);
    }
  };

  const handleCopy = async (record: PlanRecord) => {
    try {
      await copyPlan(record.id);
      await reload();
      message.success('已复制方案');
    } catch (copyError) {
      message.error(errorMessage(copyError));
    }
  };

  const handleDelete = (entry: PlanEntry) => {
    const id = entry.status === 'ok' ? entry.record.id : entry.id;
    const title = entry.status === 'ok' ? entry.record.title : entry.title;
    if (!id) {
      message.error('方案编号缺失，无法删除');
      return;
    }

    modal.confirm({
      title: '删除方案？',
      content: `将删除“${title}”及其本地数据，删除后无法恢复。`,
      okText: '删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        try {
          await deletePlan(id);
          await reload();
          message.success('已删除方案');
        } catch (deleteError) {
          message.error(errorMessage(deleteError));
          throw deleteError;
        }
      },
    });
  };

  const renderEntry = (entry: PlanEntry) => {
    if (entry.status === 'incompatible') {
      return (
        <div className="plan-item" key={entry.id || entry.title}>
          <div className="plan-head">
            <span className="plan-title">{entry.title}</span>
            <Tag color="error">方案数据不兼容</Tag>
            <span className="muted">{entry.reason}</span>
            <div className="plan-actions">
              <Button size="small" danger onClick={() => handleDelete(entry)}>
                删除
              </Button>
            </div>
          </div>
        </div>
      );
    }

    const record = entry.record;
    const plan = record.plan;
    const isExpanded = expandedIds.has(record.id);

    return (
      <div className="plan-item" key={record.id}>
        <div className="plan-head">
          <button
            type="button"
            className="plan-toggle"
            aria-label={isExpanded ? '折叠方案' : '展开方案'}
            aria-expanded={isExpanded}
            onClick={() => toggleExpanded(record.id)}
          >
            <span className={`plan-chevron${isExpanded ? ' open' : ''}`} aria-hidden="true">
              ›
            </span>
          </button>
          <div className="plan-heading">
            <span className="plan-title">{record.title}</span>
            <span className="plan-meta">
              {plan.start_date} 至 {plan.end_date} · {plan.days} 天 {plan.nights} 晚 · ¥
              {plan.total_budget.total}
            </span>
          </div>
          <div className="plan-actions">
            <Button
              size="small"
              type="primary"
              onClick={() => navigate(`/plans/${record.id}`)}
            >
              打开方案
            </Button>
            <Button size="small" onClick={() => openRename(record)}>
              重命名
            </Button>
            <Button size="small" onClick={() => handleCopy(record)}>
              复制
            </Button>
            <Button size="small" danger onClick={() => handleDelete(entry)}>
              删除
            </Button>
          </div>
        </div>
        {isExpanded && (
          <div className="plan-body">
            <div className="summary-grid">
              <div>
                城市<b>{plan.city}</b>
              </div>
              <div>
                酒店<b>{plan.hotel?.name ?? '无'}</b>
              </div>
              <div>
                每日景点<b>{plan.day_plans.map((day) => day.attractions.length).join(' / ')}</b>
              </div>
              <div>
                更新时间<b>{formatTime(record.updated_at)}</b>
              </div>
            </div>
            <div className="plan-created">
              创建于 {formatTime(record.created_at)} · 保存 {record.candidates.length} 个候选景点
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="plans-page">
      <div className="plans-head">
        <div>
          <Typography.Title level={2} style={{ margin: 0 }}>
            我的方案
          </Typography.Title>
          <span className="muted">按更新时间倒序，共 {entries.length} 个方案</span>
        </div>
        <Input
          allowClear
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="搜索方案标题"
          style={{ width: 260 }}
        />
      </div>

      {error && (
        <Alert
          type="error"
          showIcon
          message="无法读取本地方案"
          description={error}
          action={
            <Button size="small" onClick={() => void reload()}>
              重试
            </Button>
          }
          style={{ marginBottom: 16 }}
        />
      )}

      {loading ? (
        <Skeleton active paragraph={{ rows: 6 }} />
      ) : error ? null : filtered.length === 0 ? (
        <div className="empty-state">
          <p>{entries.length === 0 ? '还没有方案。生成一个行程后会自动保存在这里。' : '没有匹配的方案。'}</p>
          {entries.length === 0 && (
            <Button type="primary" onClick={() => navigate('/')}>
              去新建行程
            </Button>
          )}
        </div>
      ) : (
        <div className="plan-list">{filtered.map(renderEntry)}</div>
      )}

      <p className="list-note">
        方案只保存在当前浏览器，不上传服务器。清理浏览器数据、换浏览器或使用无痕窗口会丢失方案。
      </p>

      <Modal
        title="重命名方案"
        open={Boolean(renameTarget)}
        okText="保存"
        cancelText="取消"
        confirmLoading={renaming}
        onOk={() => void submitRename()}
        onCancel={() => setRenameTarget(null)}
      >
        <Input
          value={renameValue}
          onChange={(event) => setRenameValue(event.target.value)}
          maxLength={60}
          showCount
          placeholder="方案标题"
          onPressEnter={() => void submitRename()}
        />
      </Modal>
    </div>
  );
}
