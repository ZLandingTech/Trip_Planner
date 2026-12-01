import { useEffect, useRef, useState } from 'react';
import AMapLoader from '@amap/amap-jsapi-loader';
import { Button } from 'antd';
import type { Attraction, Hotel, TripPlan } from '../types';
import { dayColors } from '../theme';

interface Props {
  candidates: Attraction[];
  plan: TripPlan | null;
  adding: boolean;
  focusDay: number | null;
  onAdd: (attraction: Attraction) => void;
  onRemove: (attraction: Attraction, dayIndex: number) => void;
}

interface SelectedAttraction {
  attraction: Attraction;
  kind: 'candidate' | 'planned';
  dayIndex?: number;
  position: [number, number];
}

interface SelectedHotel {
  hotel: Hotel;
  kind: 'hotel';
  position: [number, number];
}

type Selected = SelectedAttraction | SelectedHotel;

const CARD_WIDTH = 240;
const CARD_HEIGHT = 170;

function bindMarkerClick(element: HTMLElement, handler: () => void): void {
  element.setAttribute('role', 'button');
  element.tabIndex = 0;
  element.addEventListener('click', (event) => {
    event.stopPropagation();
    handler();
  });
  element.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      handler();
    }
  });
}

export default function MapView({
  candidates,
  plan,
  adding,
  focusDay,
  onAdd,
  onRemove,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const amapRef = useRef<any>(null);
  const onAddRef = useRef(onAdd);
  const onRemoveRef = useRef(onRemove);
  const dayOverlaysRef = useRef<Record<number, any[]>>({});
  const allOverlaysRef = useRef<any[]>([]);

  onAddRef.current = onAdd;
  onRemoveRef.current = onRemove;

  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Selected | null>(null);
  const [, setViewVersion] = useState(0);

  const key = import.meta.env.VITE_AMAP_WEB_JS_KEY;

  useEffect(() => {
    if (!key) {
      return;
    }

    let cancelled = false;
    let map: any;

    async function init() {
      try {
        if (import.meta.env.VITE_AMAP_SECURITY_CODE) {
          (window as any)._AMapSecurityConfig = {
            securityJsCode: import.meta.env.VITE_AMAP_SECURITY_CODE,
          };
        }
        const AMap = await AMapLoader.load({
          key,
          version: '2.0',
          plugins: ['AMap.Marker', 'AMap.Polyline', 'AMap.Text'],
        });
        if (cancelled || !containerRef.current) {
          return;
        }
        amapRef.current = AMap;
        map = new AMap.Map(containerRef.current, {
          zoom: 11,
          center: [116.397, 39.909],
          mapStyle: 'amap://styles/whitesmoke',
          features: ['bg', 'road', 'building'],
        });
        mapRef.current = map;
        setReady(true);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : '地图加载失败');
      }
    }

    init();

    return () => {
      cancelled = true;
      map?.destroy();
      mapRef.current = null;
      amapRef.current = null;
      setReady(false);
    };
  }, [key]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) {
      return;
    }
    let frame = 0;
    const update = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => setViewVersion((value) => value + 1));
    };
    map.on('mapmove', update);
    map.on('zoomchange', update);
    map.on('resize', update);
    return () => {
      window.cancelAnimationFrame(frame);
      map.off('mapmove', update);
      map.off('zoomchange', update);
      map.off('resize', update);
    };
  }, [ready]);

  useEffect(() => {
    const map = mapRef.current;
    const AMap = amapRef.current;
    if (!map || !AMap || !ready) {
      return;
    }

    map.clearMap();
    const overlays: any[] = [];
    const plannedIds = new Set<string>();
    dayOverlaysRef.current = {};

    if (plan) {
      for (const day of plan.day_plans) {
        for (const item of day.attractions) {
          plannedIds.add(item.poi_id);
        }
      }
    }

    for (const candidate of candidates) {
      if (plannedIds.has(candidate.poi_id)) {
        continue;
      }

      const wrapper = document.createElement('div');
      wrapper.className = `map-marker-wrap candidate-wrap${adding ? ' show-labels' : ''}`;

      const dot = document.createElement('div');
      dot.className = 'map-marker candidate';

      const label = document.createElement('span');
      label.className = 'map-marker-label';
      label.textContent = candidate.name;

      wrapper.append(dot, label);

      const marker = new AMap.Marker({
        position: [candidate.lng, candidate.lat],
        content: wrapper,
        offset: new AMap.Pixel(-7, -7),
        zIndex: 20,
      });
      bindMarkerClick(wrapper, () => {
        if (adding) {
          onAddRef.current(candidate);
          return;
        }
        setSelected({
          attraction: candidate,
          kind: 'candidate',
          position: [candidate.lng, candidate.lat],
        });
      });
      overlays.push(marker);
    }

    if (plan) {
      for (const day of plan.day_plans) {
        const color = dayColors[day.day_index % dayColors.length];
        const dayOverlays: any[] = [];

        for (const item of day.attractions) {
          const wrapper = document.createElement('div');
          wrapper.className = 'map-marker-wrap planned-wrap';

          const dot = document.createElement('div');
          dot.className = 'map-marker planned';
          dot.style.background = color;

          const label = document.createElement('span');
          label.className = 'map-marker-label';
          label.textContent = item.name;

          wrapper.append(dot, label);

          const marker = new AMap.Marker({
            position: [item.lng, item.lat],
            content: wrapper,
            offset: new AMap.Pixel(-9, -9),
            zIndex: 100 + day.day_index,
          });
          bindMarkerClick(wrapper, () => {
            setSelected({
              attraction: item,
              kind: 'planned',
              dayIndex: day.day_index,
              position: [item.lng, item.lat],
            });
          });
          dayOverlays.push(marker);
        }

        if (day.attractions.length > 1) {
          const polyline = new AMap.Polyline({
            path: day.attractions.map((item) => [item.lng, item.lat]),
            strokeColor: color,
            strokeWeight: 3,
            strokeOpacity: 0.85,
            showDir: true,
          });
          dayOverlays.push(polyline);
        }

        const middle = day.attractions[Math.floor(day.attractions.length / 2)];
        if (middle) {
          const dayText = new AMap.Text({
            text: `Day ${day.day_index + 1}`,
            position: [middle.lng, middle.lat],
            offset: new AMap.Pixel(0, -28),
            style: {
              'background-color': '#ffffff',
              border: '1px solid #D3DAD5',
              'border-radius': '3px',
              padding: '1px 5px',
              'font-size': '11px',
              color: '#1B2421',
            },
          });
          dayOverlays.push(dayText);
        }

        dayOverlaysRef.current[day.day_index] = dayOverlays;
        overlays.push(...dayOverlays);
      }

      const hotel = plan.hotel;
      if (hotel && hotel.lng != null && hotel.lat != null) {
        const hotelPosition: [number, number] = [hotel.lng, hotel.lat];
        const wrapper = document.createElement('div');
        wrapper.className = 'map-marker-wrap hotel-wrap';

        const badge = document.createElement('div');
        badge.className = 'map-marker hotel';
        badge.textContent = 'H';

        const label = document.createElement('span');
        label.className = 'map-marker-label';
        label.textContent = '酒店';

        wrapper.append(badge, label);

        const marker = new AMap.Marker({
          position: hotelPosition,
          content: wrapper,
          offset: new AMap.Pixel(-11, -11),
          zIndex: 200,
        });
        bindMarkerClick(wrapper, () => {
          setSelected({ hotel, kind: 'hotel', position: hotelPosition });
        });
        overlays.push(marker);

        for (const dayOverlays of Object.values(dayOverlaysRef.current)) {
          dayOverlays.push(marker);
        }
      }
    }

    allOverlaysRef.current = overlays;

    if (overlays.length > 0) {
      map.add(overlays);
      map.setFitView(overlays, true, [60, 60, 60, 60]);
    }

    setSelected(null);
  }, [ready, candidates, plan, adding]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) {
      return;
    }
    const overlays =
      focusDay === null
        ? allOverlaysRef.current
        : dayOverlaysRef.current[focusDay] ?? [];
    if (overlays.length > 0) {
      map.setFitView(overlays, true, [90, 90, 90, 90]);
    }
  }, [focusDay, ready, plan]);

  if (!key) {
    return <div className="map-placeholder">未配置 VITE_AMAP_WEB_JS_KEY，地图暂不可用</div>;
  }
  if (error) {
    return <div className="map-placeholder">地图加载失败：{error}</div>;
  }

  const map = mapRef.current;
  const container = containerRef.current;
  let cardPosition: { left: number; top: number } | null = null;

  if (selected && map && container) {
    const pixel = map.lngLatToContainer(selected.position);
    const minX = CARD_WIDTH / 2 + 8;
    const maxX = Math.max(minX, container.clientWidth - CARD_WIDTH / 2 - 8);
    const minY = CARD_HEIGHT + 8;
    const maxY = Math.max(minY, container.clientHeight - 8);
    cardPosition = {
      left: Math.min(Math.max(pixel.x, minX), maxX),
      top: Math.min(Math.max(pixel.y, minY), maxY),
    };
  }

  return (
    <div className={`map-wrap${adding ? ' adding' : ''}`}>
      <div ref={containerRef} className="map-canvas" />
      {selected && cardPosition && (
        <div className="selection-card" style={cardPosition}>
          <div className="selection-head">
            <strong>
              {selected.kind === 'hotel' ? selected.hotel.name : selected.attraction.name}
            </strong>
            <button
              type="button"
              className="selection-close"
              onClick={() => setSelected(null)}
              aria-label="关闭"
            >
              ×
            </button>
          </div>
          {selected.kind === 'hotel' ? (
            <>
              {selected.hotel.address && (
                <div className="selection-line">地址：{selected.hotel.address}</div>
              )}
              {selected.hotel.rating != null && (
                <div className="selection-line">参考评分 {selected.hotel.rating}</div>
              )}
              <div className="selection-line">
                参考价格 ¥{selected.hotel.estimated_cost}/晚
                {selected.hotel.price_range ? `（${selected.hotel.price_range}）` : ''}
              </div>
              {selected.hotel.distance && (
                <div className="selection-line">{selected.hotel.distance}</div>
              )}
              {selected.hotel.hotel_type && (
                <div className="selection-line">类型：{selected.hotel.hotel_type}</div>
              )}
            </>
          ) : (
            <>
              <div className="selection-line">参考门票 ¥{selected.attraction.ticket_price ?? '未知'}</div>
              <div className="selection-line">建议游玩 {selected.attraction.duration_minutes} 分钟</div>
              {selected.attraction.highlight && (
                <div className="selection-line">{selected.attraction.highlight}</div>
              )}
              {selected.kind === 'candidate' ? (
                <Button
                  size="small"
                  type="primary"
                  onClick={() => {
                    onAddRef.current(selected.attraction);
                    setSelected(null);
                  }}
                >
                  加入行程
                </Button>
              ) : (
                <Button
                  size="small"
                  danger
                  onClick={() => {
                    onRemoveRef.current(selected.attraction, selected.dayIndex ?? 0);
                    setSelected(null);
                  }}
                >
                  从行程移除
                </Button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
