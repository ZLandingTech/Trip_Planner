"""后台任务入口。"""

import asyncio

from app.jobs.store import JobStore
from app.services.amap import AmapService
from app.services.llm import LlmService
from app.services.planner import retry_job, run_job
from app.services.weather import AmapWeatherService

_tasks: set[asyncio.Task[None]] = set()


def _track(task: asyncio.Task[None]) -> None:
    _tasks.add(task)
    task.add_done_callback(_tasks.discard)


def start_job(
    job_id: str,
    store: JobStore,
    amap: AmapService,
    weather: AmapWeatherService,
    llm: LlmService,
) -> None:
    _track(asyncio.create_task(run_job(job_id, store, amap, weather, llm)))


def start_retry(
    job_id: str,
    store: JobStore,
    llm: LlmService,
) -> None:
    _track(asyncio.create_task(retry_job(job_id, store, llm)))
