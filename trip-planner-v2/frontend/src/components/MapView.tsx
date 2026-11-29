import { useEffect, useRef, useState } from 'react';
import AMapLoader from '@amap/amap-jsapi-loader';
import { Button } from 'antd';
import type { Attraction, TripPlan } from '../types';
import { dayColors } from '../theme';

interface Props {
  candidates: Attraction[];
  plan: TripPlan | null;
  adding: boolean;
  onAdd: (attraction: Attraction) => void;
  onRemove: (attraction: Attraction, dayIndex: number) => void;
}

interface Selected {
  attraction: Attraction;
  kind: 'candidate' | 'planned';
  dayIndex?: number;
  x: number;
  y: number;
}

export default function MapView({ candidates, plan, adding, onAdd, onRemove }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const amapRef = useRef<any>(null);
  const onAddRef = useRef(onAdd);
  const onRemoveRef = useRef(onRemove);

  onAddRef.current = onAdd;
  onRemoveRef.current = onRemove;

  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Selected | null>(null);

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
          plugins: ['AMap.Marker', 'AMap.Polyline'],
        });
        if (cancelled || !containerRef.current) {
          return;
        }
        amapRef.current = AMap;
        map = new AMap.Map(containerRef.current, {
          zoom: 11,
          center: [116.397, 39.909],
          mapStyle: 'amap://styles/whitesmoke',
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
    const AMap = amapRef.current;
    if (!map || !AMap || !ready) {
      return;
    }

    map.clearMap();
    const overlays: any[] = [];
    const plannedIds = new Set<string>();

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
      const element = document.createElement('div');
      element.className = `map-marker candidate${adding ? ' selectable' : ''}`;
      const marker = new AMap.Marker({
        position: [candidate.lng, candidate.lat],
        content: element,
        offset: new AMap.Pixel(-6, -6),
      });
      marker.on('click', () => {
        if (adding) {
          onAddRef.current(candidate);
          return;
        }
        const pixel = map.lngLatToContainer(marker.getPosition());
        setSelected({ attraction: candidate, kind: 'candidate', x: pixel.x, y: pixel.y });
      });
      overlays.push(marker);
    }

    if (plan) {
      for (const day of plan.day_plans) {
        const color = dayColors[day.day_index % dayColors.length];
        for (const item of day.attractions) {
          const element = document.createElement('div');
          element.className = 'map-marker planned';
          element.style.background = color;
          const marker = new AMap.Marker({
            position: [item.lng, item.lat],
            content: element,
            offset: new AMap.Pixel(-7, -7),
          });
          marker.on('click', () => {
            const pixel = map.lngLatToContainer(marker.getPosition());
            setSelected({
              attraction: item,
              kind: 'planned',
              dayIndex: day.day_index,
              x: pixel.x,
              y: pixel.y,
            });
          });
          overlays.push(marker);
        }

        if (day.attractions.length > 1) {
          overlays.push(
            new AMap.Polyline({
              path: day.attractions.map((item) => [item.lng, item.lat]),
              strokeColor: color,
              strokeWeight: 3,
              strokeOpacity: 0.85,
              showDir: true,
            }),
          );
        }
      }
    }

    if (overlays.length > 0) {
      map.add(overlays);
      map.setFitView(overlays, false, [60, 60, 60, 60]);
    }

    setSelected(null);
  }, [ready, candidates, plan, adding]);

  if (!key) {
    return <div className="map-placeholder">未配置 VITE_AMAP_WEB_JS_KEY，地图暂不可用</div>;
  }
  if (error) {
    return <div className="map-placeholder">地图加载失败：{error}</div>;
  }

  return (
    <div className={`map-wrap${adding ? ' adding' : ''}`}>
      <div ref={containerRef} className="map-canvas" />
      {selected && (
        <div className="selection-card" style={{ left: selected.x, top: selected.y }}>
          <div className="selection-head">
            <strong>{selected.attraction.name}</strong>
            <button
              type="button"
              className="selection-close"
              onClick={() => setSelected(null)}
              aria-label="关闭"
            >
              ×
            </button>
          </div>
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
        </div>
      )}
    </div>
  );
}
