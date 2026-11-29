"""旅行任务路由。"""

from fastapi import APIRouter, Header

from app.deps import amap, llm, store
from app.errors import ApiError
from app.jobs.runner import start_job, start_retry
from app.models.schemas import CreateTripResponse, JobResponse, TripRequest

router = APIRouter(prefix="/trips", tags=["trips"])


@router.post("", response_model=CreateTripResponse, status_code=202)
async def create_trip(
    request: TripRequest,
    user_id: str = Header(..., alias="X-User-Id"),
) -> CreateTripResponse:
    job = await store.create(user_id=user_id, city=request.city, days=request.days)
    start_job(job.id, store, amap, llm)
    return CreateTripResponse(job_id=job.id, status=job.status)


@router.get("/{job_id}", response_model=JobResponse)
async def get_trip(job_id: str) -> JobResponse:
    job = await store.get(job_id)
    if job is None:
        raise ApiError(404, "JOB_NOT_FOUND", "任务不存在或已过期")
    return store.to_response(job)


@router.post("/{job_id}/retry", response_model=CreateTripResponse, status_code=202)
async def retry_trip(job_id: str) -> CreateTripResponse:
    job = await store.get(job_id)
    if job is None:
        raise ApiError(404, "JOB_NOT_FOUND", "任务不存在或已过期")
    if job.status != "failed" or not job.candidates:
        raise ApiError(409, "RETRY_NOT_ALLOWED", "只有规划失败且已有候选景点时才能重试")

    start_retry(job.id, store, llm)
    return CreateTripResponse(job_id=job.id, status="planning")
