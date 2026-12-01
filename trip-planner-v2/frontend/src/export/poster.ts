import type { PlanRecord } from '../types';
import { dayColors } from '../theme';
import type { MapView } from './mapView';
import { projectPixel } from './mapView';

const WIDTH = 1200;
const PADDING = 72;
const CONTENT_WIDTH = WIDTH - PADDING * 2;
const TOP = 72;
const HEADER_HEIGHT = 128;
const MAP_TOP = TOP + HEADER_HEIGHT + 24;
const MAP_HEIGHT = 560;
const HOTEL_TOP = MAP_TOP + MAP_HEIGHT + 18;
const HOTEL_HEIGHT = 92;
const DAYS_TOP = HOTEL_TOP + HOTEL_HEIGHT + 26;
const DAY_ROW_HEIGHT = 250;
const COLUMN_GAP = 24;
const FOOTER_GAP = 16;
const FOOTER_HEIGHT = 54;
const BOTTOM = 72;
const FONT_FAMILY =
  '-apple-system, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif';

const mealLabel: Record<string, string> = {
  breakfast: '早餐',
  lunch: '午餐',
  dinner: '晚餐',
};

function setFont(
  ctx: CanvasRenderingContext2D,
  size: number,
  weight: number,
  color: string,
): void {
  ctx.font = `${weight} ${size}px ${FONT_FAMILY}`;
  ctx.fillStyle = color;
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) {
    return text;
  }
  let result = text;
  while (result.length > 0 && ctx.measureText(`${result}…`).width > maxWidth) {
    result = result.slice(0, -1);
  }
  return `${result}…`;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawDayLabel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
): void {
  setFont(ctx, 11, 600, '#1B2421');
  const width = ctx.measureText(text).width + 14;
  const height = 22;
  const left = Math.min(Math.max(x - width / 2, PADDING + 8), PADDING + CONTENT_WIDTH - width - 8);
  const top = Math.min(Math.max(y - 30, MAP_TOP + 8), MAP_TOP + MAP_HEIGHT - height - 8);

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#D3DAD5';
  ctx.lineWidth = 1;
  roundRect(ctx, left, top, width, height, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1B2421';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, left + 7, top + height / 2 + 0.5);
  ctx.textBaseline = 'alphabetic';
}

function drawHeader(ctx: CanvasRenderingContext2D, record: PlanRecord): void {
  const plan = record.plan;

  setFont(ctx, 12, 600, '#176B5B');
  ctx.fillText('AI 旅行规划助手', PADDING, TOP + 18);

  setFont(ctx, 34, 600, '#1B2421');
  ctx.fillText(truncateText(ctx, record.title, 760), PADDING, TOP + 64);

  setFont(ctx, 15, 400, '#66736D');
  ctx.fillText(
    `${plan.start_date} 至 ${plan.end_date} · ${plan.days} 天 ${plan.nights} 晚`,
    PADDING,
    TOP + 94,
  );

  ctx.textAlign = 'right';
  setFont(ctx, 30, 600, '#1B2421');
  ctx.fillText(`¥${plan.total_budget.total.toLocaleString('zh-CN')}`, WIDTH - PADDING, TOP + 54);
  setFont(ctx, 11, 400, '#66736D');
  ctx.fillText('总预算', WIDTH - PADDING, TOP + 76);
  ctx.textAlign = 'left';
}

function drawMap(
  ctx: CanvasRenderingContext2D,
  record: PlanRecord,
  view: MapView,
  mapImage: HTMLImageElement,
): void {
  ctx.drawImage(mapImage, PADDING, MAP_TOP, CONTENT_WIDTH, MAP_HEIGHT);

  for (const day of record.plan.day_plans) {
    if (day.attractions.length === 0) {
      continue;
    }
    const pixels = day.attractions.map((attraction) =>
      projectPixel({ lng: attraction.lng, lat: attraction.lat }, view),
    );
    const x = pixels.reduce((total, pixel) => total + pixel.x, 0) / pixels.length;
    const y = pixels.reduce((total, pixel) => total + pixel.y, 0) / pixels.length;
    drawDayLabel(
      ctx,
      PADDING + x,
      MAP_TOP + y,
      `Day ${day.day_index + 1}`,
    );
  }
}

function drawHotel(ctx: CanvasRenderingContext2D, record: PlanRecord): void {
  const plan = record.plan;
  const hotel = plan.hotel;

  ctx.strokeStyle = '#D3DAD5';
  ctx.lineWidth = 1;
  ctx.strokeRect(PADDING, HOTEL_TOP, CONTENT_WIDTH, HOTEL_HEIGHT);

  if (!hotel) {
    setFont(ctx, 14, 400, '#66736D');
    ctx.fillText('无住宿', PADDING + 16, HOTEL_TOP + 38);
    return;
  }

  setFont(ctx, 17, 600, '#1B2421');
  ctx.fillText(truncateText(ctx, hotel.name, 700), PADDING + 16, HOTEL_TOP + 32);

  const meta: string[] = [];
  if (hotel.rating != null) {
    meta.push(`参考评分 ${hotel.rating}`);
  }
  if (hotel.distance) {
    meta.push(hotel.distance);
  }
  if (hotel.hotel_type) {
    meta.push(hotel.hotel_type);
  }
  setFont(ctx, 12, 400, '#66736D');
  ctx.fillText(truncateText(ctx, meta.join(' · '), 760), PADDING + 16, HOTEL_TOP + 58);

  ctx.textAlign = 'right';
  setFont(ctx, 15, 600, '#176B5B');
  ctx.fillText(`¥${hotel.estimated_cost}/晚`, PADDING + CONTENT_WIDTH - 16, HOTEL_TOP + 32);
  setFont(ctx, 11, 400, '#66736D');
  const total = hotel.estimated_cost * plan.nights;
  ctx.fillText(`${plan.nights} 晚 · 住宿 ¥${total}`, PADDING + CONTENT_WIDTH - 16, HOTEL_TOP + 54);
  ctx.textAlign = 'left';
}

function drawDays(ctx: CanvasRenderingContext2D, record: PlanRecord): void {
  const columnWidth = (CONTENT_WIDTH - COLUMN_GAP) / 2;

  for (const day of record.plan.day_plans) {
    const row = Math.floor(day.day_index / 2);
    const column = day.day_index % 2;
    const x = PADDING + column * (columnWidth + COLUMN_GAP);
    const y = DAYS_TOP + row * DAY_ROW_HEIGHT;
    const color = dayColors[day.day_index % dayColors.length];

    ctx.fillStyle = color;
    ctx.fillRect(x, y, columnWidth, 4);

    setFont(ctx, 14, 600, '#1B2421');
    ctx.fillText(`Day ${day.day_index + 1} · ${day.date}`, x, y + 26);

    ctx.textAlign = 'right';
    ctx.fillText(`¥${day.budget.total.toLocaleString('zh-CN')}`, x + columnWidth, y + 26);
    ctx.textAlign = 'left';

    let cursor = y + 52;
    setFont(ctx, 13, 400, '#1B2421');
    for (const attraction of day.attractions) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x + 5, cursor - 4, 3, 0, Math.PI * 2);
      ctx.fill();
      setFont(ctx, 13, 400, '#1B2421');
      ctx.fillText(truncateText(ctx, attraction.name, columnWidth - 18), x + 14, cursor);
      cursor += 24;
    }

    cursor += 10;
    setFont(ctx, 12, 400, '#66736D');
    for (const meal of day.meals) {
      const label = mealLabel[meal.type] ?? meal.type;
      ctx.fillText(
        truncateText(ctx, `${label} · ${meal.name}`, columnWidth - 4),
        x,
        cursor,
      );
      cursor += 22;
    }
  }
}

function drawFooter(ctx: CanvasRenderingContext2D, footerTop: number): void {
  ctx.strokeStyle = '#D3DAD5';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PADDING, footerTop);
  ctx.lineTo(WIDTH - PADDING, footerTop);
  ctx.stroke();

  setFont(ctx, 11, 400, '#66736D');
  ctx.fillText('由 AI 旅行规划助手生成', PADDING, footerTop + 26);
  ctx.textAlign = 'right';
  ctx.fillText('价格、评分和天气为参考信息', WIDTH - PADDING, footerTop + 26);
  ctx.textAlign = 'left';
}

export function getPosterHeight(dayCount: number): number {
  const rows = Math.ceil(dayCount / 2);
  return DAYS_TOP + rows * DAY_ROW_HEIGHT + FOOTER_GAP + FOOTER_HEIGHT + BOTTOM;
}

export function renderPoster(
  record: PlanRecord,
  view: MapView,
  mapImage: HTMLImageElement,
): HTMLCanvasElement {
  const height = getPosterHeight(record.plan.days);
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('无法创建图片画布');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, WIDTH, height);
  ctx.textBaseline = 'alphabetic';

  drawHeader(ctx, record);
  drawMap(ctx, record, view, mapImage);
  drawHotel(ctx, record);
  drawDays(ctx, record);

  const rows = Math.ceil(record.plan.days / 2);
  const footerTop = DAYS_TOP + rows * DAY_ROW_HEIGHT + FOOTER_GAP;
  drawFooter(ctx, footerTop);

  return canvas;
}
