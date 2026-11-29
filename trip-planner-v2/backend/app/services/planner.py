"""旅行规划任务编排。"""

import logging

from app.errors import AmapError, LlmError
from app.jobs.store import JobStore
from app.models.schemas import ErrorInfo
from app.services.amap import AmapService
from app.services.llm import LlmService

logger = logging.getLogger(__name__)


async def run_job(
    job_id: str,
    store: JobStore,
    amap: AmapService,
    llm: LlmService,
) -> None:
    """搜索景点并生成行程。"""
    job = await store.get(job_id)
    if job is None:
        return

    await store.update(job_id, status="searching", progress=30, error=None)

    try:
        candidates = await amap.search_attractions(job.city)
        if not candidates:
            raise AmapError("没有搜索到可用景点")

        await store.update(
            job_id,
            candidates=candidates,
            status="planning",
            progress=70,
        )

        plan = await llm.plan_trip(job.city, job.days, candidates)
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
    """用已有候选景点重新规划。"""
    job = await store.get(job_id)
    if job is None:
        return

    await store.update(job_id, status="planning", progress=70, plan=None, error=None)

    try:
        plan = await llm.plan_trip(job.city, job.days, job.candidates)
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
