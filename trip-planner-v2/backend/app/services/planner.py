"""旅行规划任务编排。"""

import logging
import time
from typing import Any, Awaitable

from app.errors import AmapError, LlmError
from app.jobs.store import JobStore
from app.logging_config import log_event
from app.models.schemas import ErrorInfo
from app.services.amap import AmapService
from app.services.llm import LlmService
from app.services.weather import AmapWeatherService, WeatherResult

logger = logging.getLogger(__name__)


async def _run_stage(
    job_id: str,
    stage: str,
    awaitable: Awaitable[Any],
    error_code: str,
) -> Any:
    """执行一个阶段并记录耗时。"""
    started = time.perf_counter()
    try:
        result = await awaitable
    except Exception as exc:
        log_event(
            logger,
            "stage_failed",
            job_id=job_id,
            stage=stage,
            duration_ms=round((time.perf_counter() - started) * 1000),
            status="failed",
            error_code=error_code,
            error_message=(str(exc) or exc.__class__.__name__)[:500],
        )
        raise

    log_event(
        logger,
        "stage",
        job_id=job_id,
        stage=stage,
        duration_ms=round((time.perf_counter() - started) * 1000),
        status="ok",
    )
    return result


async def run_job(
    job_id: str,
    store: JobStore,
    amap: AmapService,
    weather: AmapWeatherService,
    llm: LlmService,
) -> None:
    """搜索景点、酒店、餐厅、查询天气并生成行程。"""
    job = await store.get(job_id)
    if job is None:
        return

    await store.update(job_id, status="searching", progress=30, error=None)
    request = job.request
    started = time.perf_counter()

    try:
        # 高德个人 Key 的 QPS 较低，四类请求并发会触发 CUQPS_HAS_EXCEEDED_THE_LIMIT，因此顺序请求。
        candidates = await _run_stage(
            job_id,
            "search_attractions",
            amap.search_attractions(request.city),
            "SEARCH_FAILED",
        )
        hotels = await _run_stage(
            job_id,
            "search_hotels",
            amap.search_hotels(request.city),
            "SEARCH_FAILED",
        )
        restaurants = await _run_stage(
            job_id,
            "search_restaurants",
            amap.search_restaurants(request.city),
            "SEARCH_FAILED",
        )

        weather_started = time.perf_counter()
        weather_result = await weather.fetch(request.city, request.start_date, request.end_date)
        log_event(
            logger,
            "stage",
            job_id=job_id,
            stage="weather",
            duration_ms=round((time.perf_counter() - weather_started) * 1000),
            status="degraded" if weather_result.note else "ok",
        )

        if not candidates:
            raise AmapError("没有搜索到可用景点")
        if not hotels:
            raise AmapError("没有搜索到可用酒店")
        if not restaurants:
            raise AmapError("没有搜索到可用餐厅")

        await store.update(
            job_id,
            candidates=candidates,
            hotel_candidates=hotels,
            restaurant_candidates=restaurants,
            weather_info=weather_result.items,
            weather_note=weather_result.note,
            status="planning",
            progress=70,
        )

        plan = await _run_stage(
            job_id,
            "planning",
            llm.plan_trip(request, candidates, hotels, restaurants, weather_result),
            "PLAN_FAILED",
        )
        await store.update(job_id, plan=plan, status="done", progress=100)
        log_event(
            logger,
            "job_done",
            job_id=job_id,
            stage="job",
            duration_ms=round((time.perf_counter() - started) * 1000),
            status="done",
        )

    except AmapError as exc:
        log_event(
            logger,
            "job_failed",
            job_id=job_id,
            stage="job",
            duration_ms=round((time.perf_counter() - started) * 1000),
            status="failed",
            error_code="SEARCH_FAILED",
            error_message=str(exc)[:500],
        )
        await store.update(
            job_id,
            status="failed",
            error=ErrorInfo(code="SEARCH_FAILED", message=str(exc)),
        )
    except LlmError as exc:
        log_event(
            logger,
            "job_failed",
            job_id=job_id,
            stage="job",
            duration_ms=round((time.perf_counter() - started) * 1000),
            status="failed",
            error_code="PLAN_FAILED",
            error_message=str(exc)[:500],
        )
        await store.update(
            job_id,
            status="failed",
            error=ErrorInfo(code="PLAN_FAILED", message=str(exc)),
        )
    except Exception as exc:
        log_event(
            logger,
            "job_failed",
            job_id=job_id,
            stage="job",
            duration_ms=round((time.perf_counter() - started) * 1000),
            status="failed",
            error_code="INTERNAL_ERROR",
            error_message=str(exc)[:500],
        )
        logger.exception("任务 %s 执行失败", job_id)
        await store.update(
            job_id,
            status="failed",
            error=ErrorInfo(code="INTERNAL_ERROR", message="服务内部错误"),
        )


async def retry_job(
    job_id: str,
    store: JobStore,
    llm: LlmService,
) -> None:
    """用已有候选景点、酒店、餐厅和天气重新规划。"""
    job = await store.get(job_id)
    if job is None:
        return

    await store.update(job_id, status="planning", progress=70, plan=None, error=None)
    started = time.perf_counter()

    try:
        weather_result = WeatherResult(items=job.weather_info, note=job.weather_note)
        plan = await _run_stage(
            job_id,
            "planning",
            llm.plan_trip(
                job.request,
                job.candidates,
                job.hotel_candidates,
                job.restaurant_candidates,
                weather_result,
            ),
            "PLAN_FAILED",
        )
        await store.update(job_id, plan=plan, status="done", progress=100)
        log_event(
            logger,
            "job_done",
            job_id=job_id,
            stage="job",
            duration_ms=round((time.perf_counter() - started) * 1000),
            status="done",
        )
    except LlmError as exc:
        log_event(
            logger,
            "job_failed",
            job_id=job_id,
            stage="job",
            duration_ms=round((time.perf_counter() - started) * 1000),
            status="failed",
            error_code="PLAN_FAILED",
            error_message=str(exc)[:500],
        )
        await store.update(
            job_id,
            status="failed",
            error=ErrorInfo(code="PLAN_FAILED", message=str(exc)),
        )
    except Exception:
        log_event(
            logger,
            "job_failed",
            job_id=job_id,
            stage="job",
            duration_ms=round((time.perf_counter() - started) * 1000),
            status="failed",
            error_code="INTERNAL_ERROR",
            error_message=str(exc)[:500],
        )
        logger.exception("任务 %s 重试失败", job_id)
        await store.update(
            job_id,
            status="failed",
            error=ErrorInfo(code="INTERNAL_ERROR", message="服务内部错误"),
        )
