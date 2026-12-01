"""进程内任务存储，带 TTL。"""

import asyncio
import time
import uuid
from dataclasses import dataclass, field

from app.models.schemas import (
    Attraction,
    ErrorInfo,
    Hotel,
    JobResponse,
    JobStatus,
    Restaurant,
    TripPlan,
    TripRequest,
    WeatherInfo,
)


@dataclass
class Job:
    """一次旅行规划任务。"""

    id: str
    user_id: str
    request: TripRequest
    status: JobStatus = "queued"
    progress: int = 0
    candidates: list[Attraction] = field(default_factory=list)
    hotel_candidates: list[Hotel] = field(default_factory=list)
    restaurant_candidates: list[Restaurant] = field(default_factory=list)
    weather_info: list[WeatherInfo] = field(default_factory=list)
    weather_note: str = ""
    plan: TripPlan | None = None
    error: ErrorInfo | None = None
    created_at: float = field(default_factory=time.time)
    updated_at: float = field(default_factory=time.time)

    @property
    def days(self) -> int:
        return self.request.days

    @property
    def nights(self) -> int:
        return self.request.nights


class JobStore:
    """内存任务表。MVP 单 worker 使用。"""

    def __init__(self, ttl_minutes: int = 30) -> None:
        self._jobs: dict[str, Job] = {}
        self._ttl_seconds = ttl_minutes * 60
        self._lock = asyncio.Lock()

    async def create(self, user_id: str, request: TripRequest) -> Job:
        async with self._lock:
            self._cleanup_locked()
            job = Job(id=str(uuid.uuid4()), user_id=user_id, request=request)
            self._jobs[job.id] = job
            return job

    async def create_checked(
        self,
        user_id: str,
        request: TripRequest,
    ) -> tuple[Job | None, Job | None]:
        """同一用户已有活动任务时拒绝创建，返回 (新任务, 活动任务)。"""
        async with self._lock:
            self._cleanup_locked()
            for existing in self._jobs.values():
                if existing.user_id == user_id and existing.status in (
                    "queued",
                    "searching",
                    "planning",
                ):
                    return None, existing

            job = Job(id=str(uuid.uuid4()), user_id=user_id, request=request)
            self._jobs[job.id] = job
            return job, None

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
