import type { PlanRecord, TripPlan } from '../types';
import { fetchMapSnapshot } from '../services/api';
import { buildMapView, ExportError } from './mapView';
import { renderPoster } from './poster';
import { buildSnapshotPayload } from './snapshot';

export interface ExportedImage {
  blob: Blob;
  fileName: string;
}

export function buildExportFileName(plan: TripPlan): string {
  const city = plan.city.replace(/[\\/:*?"<>|]/g, '_');
  return `trip-planner-${city}-${plan.start_date}.png`;
}

function loadImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new ExportError('地图图片无法读取'));
    };
    image.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new ExportError('图片生成失败'));
      }
    }, 'image/png');
  });
}

export async function createPlanImage(record: PlanRecord): Promise<ExportedImage> {
  const view = buildMapView(record.plan);
  const payload = buildSnapshotPayload(record.plan, view);

  let mapBlob: Blob;
  try {
    mapBlob = await fetchMapSnapshot(payload);
  } catch (error) {
    throw new ExportError(error instanceof Error ? error.message : '地图快照获取失败');
  }

  const mapImage = await loadImage(mapBlob);
  const canvas = renderPoster(record, view, mapImage);
  const blob = await canvasToBlob(canvas);
  return { blob, fileName: buildExportFileName(record.plan) };
}

export async function exportPlanImage(record: PlanRecord): Promise<void> {
  const { blob, fileName } = await createPlanImage(record);
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.append(link);
    link.click();
    link.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
