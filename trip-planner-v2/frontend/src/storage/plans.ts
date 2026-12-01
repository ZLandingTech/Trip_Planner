import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { PlanEntry, PlanRecord, TripPlan } from '../types';
import { copyPlanTitle, validatePlanTitle } from '../utils/planTitle';

const DB_NAME = 'trip-planner';
const DB_VERSION = 1;
const PLAN_STORE = 'plans';

interface TripPlannerDB extends DBSchema {
  plans: {
    key: string;
    value: PlanRecord;
    indexes: { by_updated_at: number };
  };
}

let dbPromise: Promise<IDBPDatabase<TripPlannerDB>> | null = null;

function getDb(): Promise<IDBPDatabase<TripPlannerDB>> {
  if (!dbPromise) {
    dbPromise = openDB<TripPlannerDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        const store = db.createObjectStore(PLAN_STORE, { keyPath: 'id' });
        store.createIndex('by_updated_at', 'updated_at');
      },
    }).catch((error) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

export class PlanNotFoundError extends Error {
  constructor() {
    super('方案不存在或已被删除');
    this.name = 'PlanNotFoundError';
  }
}

export class PlanIncompatibleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PlanIncompatibleError';
  }
}

function isPlanRecord(value: unknown): value is PlanRecord {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const record = value as Partial<PlanRecord>;
  return (
    typeof record.id === 'string' &&
    record.schema_version === 1 &&
    typeof record.title === 'string' &&
    typeof record.created_at === 'number' &&
    typeof record.updated_at === 'number' &&
    Array.isArray(record.candidates) &&
    Boolean(record.plan) &&
    typeof record.plan === 'object' &&
    Array.isArray((record.plan as TripPlan).day_plans)
  );
}

function toEntry(value: unknown): PlanEntry {
  if (isPlanRecord(value)) {
    return { status: 'ok', record: value };
  }

  const raw = (value ?? {}) as { id?: unknown; title?: unknown; schema_version?: unknown };
  const id = typeof raw.id === 'string' ? raw.id : '';
  const title = typeof raw.title === 'string' && raw.title.trim() ? raw.title : '未命名方案';
  const reason =
    raw.schema_version !== undefined && raw.schema_version !== 1
      ? `不支持的方案版本：${String(raw.schema_version)}`
      : '方案数据结构不完整';

  return { status: 'incompatible', id, title, reason };
}

function entryTimestamp(entry: PlanEntry): number {
  return entry.status === 'ok' ? entry.record.updated_at : 0;
}

export async function listPlanEntries(): Promise<PlanEntry[]> {
  const db = await getDb();
  const records = await db.getAll(PLAN_STORE);
  const entries = records.map(toEntry);
  return entries.sort((left, right) => entryTimestamp(right) - entryTimestamp(left));
}

export async function getPlanRecord(id: string): Promise<PlanRecord> {
  const db = await getDb();
  const record = await db.get(PLAN_STORE, id);
  if (!record) {
    throw new PlanNotFoundError();
  }
  const entry = toEntry(record);
  if (entry.status === 'incompatible') {
    throw new PlanIncompatibleError(entry.reason);
  }
  return entry.record;
}

export async function createPlanIfAbsent(record: PlanRecord): Promise<PlanRecord> {
  const titleError = validatePlanTitle(record.title);
  if (titleError) {
    throw new Error(titleError);
  }

  const db = await getDb();
  const tx = db.transaction(PLAN_STORE, 'readwrite');
  const existing = await tx.store.get(record.id);
  if (existing) {
    await tx.done;
    return existing;
  }

  await tx.store.put(record);
  await tx.done;
  return record;
}

export async function savePlan(record: PlanRecord): Promise<void> {
  const titleError = validatePlanTitle(record.title);
  if (titleError) {
    throw new Error(titleError);
  }

  const db = await getDb();
  await db.put(PLAN_STORE, record);
}

export async function renamePlan(id: string, title: string): Promise<PlanRecord> {
  const titleError = validatePlanTitle(title);
  if (titleError) {
    throw new Error(titleError);
  }

  const db = await getDb();
  const tx = db.transaction(PLAN_STORE, 'readwrite');
  const record = await tx.store.get(id);
  if (!record) {
    throw new PlanNotFoundError();
  }
  if (!isPlanRecord(record)) {
    throw new PlanIncompatibleError('方案数据结构不兼容，无法重命名');
  }

  const next: PlanRecord = {
    ...record,
    title: title.trim(),
    updated_at: Date.now(),
  };
  await tx.store.put(next);
  await tx.done;
  return next;
}

export async function copyPlan(id: string): Promise<PlanRecord> {
  const original = await getPlanRecord(id);
  const now = Date.now();
  const copy: PlanRecord = {
    ...structuredClone(original),
    id: crypto.randomUUID(),
    title: copyPlanTitle(original.title),
    created_at: now,
    updated_at: now,
  };

  await savePlan(copy);
  return copy;
}

export async function deletePlan(id: string): Promise<void> {
  const db = await getDb();
  await db.delete(PLAN_STORE, id);
}

export async function resetPlansDatabase(): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise.catch(() => null);
    db?.close();
    dbPromise = null;
  }
  await deleteDB(DB_NAME);
}
