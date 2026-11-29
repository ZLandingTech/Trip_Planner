"""共享依赖实例。"""

from app.config import settings
from app.jobs.store import JobStore
from app.services.amap import AmapService
from app.services.llm import LlmService
from app.services.weather import AmapWeatherService

store = JobStore(settings.job_ttl_minutes)
amap = AmapService(settings.amap_api_key)
weather = AmapWeatherService(settings.amap_api_key)
llm = LlmService(
    model=settings.llm_model_id,
    api_key=settings.llm_api_key,
    base_url=settings.llm_base_url,
    timeout=settings.llm_timeout,
)
