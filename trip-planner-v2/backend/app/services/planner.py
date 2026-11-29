"""旅行规划任务编排。"""

import asyncio
import logging

from app.errors import AmapError, LlmError
from app.jobs.store import JobStore
from app.models.schemas import ErrorInfo
from app.services.amap import AmapService
from app.services.llm import LlmService
from app.services.weather import AmapWeatherService, WeatherResult

logger = logging.getLogger(__name__)


async def run_job(
    job_id: str,
    store: JobStore,
    amap: AmapService,
    weather: AmapWeatherService,
    llm: LlmService,
) -> None:
    """搜索景点、查询天气并生成行程。"""
    job = await store.get(job_id)
    if job is None:
        return

    await store.update(job_id, status="searching", progress=30, error=None)
    request = job.request

    try:
        candidates, weather_result = await asyncio.gather(
            amap.search_attractions(request.city),
            weather.fetch(request.city, request.start_date, request.end_date),
        )
        if not candidates:
            raise AmapError("没有搜索到可用景点")

        await store.update(
            job_id,
            candidates=candidates,
            weather_info=weather_result.items,
            weather_note=weather_result.note,
            status="planning",
            progress=70,
        )

        plan = await llm.plan_trip(request, candidates, weather_result)
        await store.update(job_id, plan=plan, status="done", progress=100)

    except AmapError as exc:
        await store.update(
            job_id,
            status="failed",
            error=ErrorInfo(code="SEARCH_FAILED", message=str(exc)),
        )
    except LlmError as exc:
        await store.update(
            job_id,
            status="failed",
            error=ErrorInfo(code="PLAN_FAILED", message=str(exc)),
        )
    except Exception:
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
    """用已有候选景点和天气重新规划。"""
    job = await store.get(job_id)
    if job is None:
        return

    await store.update(job_id, status="planning", progress=70, plan=None, error=None)

    try:
        weather_result = WeatherResult(items=job.weather_info, note=job.weather_note)
        plan = await llm.plan_trip(job.request, job.candidates, weather_result)
        await store.update(job_id, plan=plan, status="done", progress=100)
    except LlmError as exc:
        await store.update(
            job_id,
            status="failed",
            error=ErrorInfo(code="PLAN_FAILED", message=str(exc)),
        )
    except Exception:
        logger.exception("任务 %s 重试失败", job_id)
        await store.update(
            job_id,
            status="failed",
            error=ErrorInfo(code="INTERNAL_ERROR", message="服务内部错误"),
        )
