"""进程内任务存储，带 TTL。"""

import asyncio
import time
import uuid
from dataclasses import dataclass, field

from app.models.schemas import (
    Attraction,
    ErrorInfo,
    JobResponse,
    JobStatus,
    TripPlan,
)


@dataclass
class Job:
    """一次旅行规划任务。"""

    id: str
    user_id: str
    city: str
    days: int
    status: JobStatus = "queued"
    progress: int = 0
    candidates: list[Attraction] = field(default_factory=list)
    plan: TripPlan | None = None
    error: ErrorInfo | None = None
    created_at: float = field(default_factory=time.time)
    updated_at: float = field(default_factory=time.time)


class JobStore:
    """内存任务表。MVP 单 worker 使用。"""

    def __init__(self, ttl_minutes: int = 30) -> None:
        self._jobs: dict[str, Job] = {}
        self._ttl_seconds = ttl_minutes * 60
        self._lock = asyncio.Lock()

    async def create(self, user_id: str, city: str, days: int) -> Job:
        async with self._lock:
            self._cleanup_locked()
            job = Job(id=str(uuid.uuid4()), user_id=user_id, city=city, days=days)
            self._jobs[job.id] = job
            return job

    async def get(self, job_id: str) -> Job | None:
        async with self._lock:
            self._cleanup_locked()
            return self._jobs.get(job_id)

    async def update(self, job_id: str, **fields: object) -> Job | None:
        async with self._lock:
            job = self._jobs.get(job_id)
            if job is None:
                return None
            for key, value in fields.items():
                setattr(job, key, value)
            job.updated_at = time.time()
            return job

    def to_response(self, job: Job) -> JobResponse:
        return JobResponse(
            job_id=job.id,
            status=job.status,
            progress=job.progress,
            candidates=job.candidates,
            plan=job.plan,
            error=job.error,
        )

    def _cleanup_locked(self) -> None:
        cutoff = time.time() - self._ttl_seconds
        expired = [job_id for job_id, job in self._jobs.items() if job.updated_at < cutoff]
        for job_id in expired:
            self._jobs.pop(job_id, None)
