"""静态地图快照路由。"""

from fastapi import APIRouter, Response

from app.deps import amap
from app.errors import AmapError, ApiError
from app.models.schemas import MapSnapshotRequest

router = APIRouter(prefix="/map-snapshot", tags=["map"])


@router.post("", response_class=Response)
async def create_map_snapshot(request: MapSnapshotRequest) -> Response:
    try:
        content = await amap.get_static_map(request)
    except AmapError as exc:
        raise ApiError(502, "MAP_SNAPSHOT_FAILED", str(exc)) from exc

    return Response(
        content=content,
        media_type="image/png",
        headers={"Cache-Control": "no-store"},
    )
