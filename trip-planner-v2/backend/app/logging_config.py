"""结构化日志配置。"""

import json
import logging
from datetime import datetime, timezone

STRUCTURED_FIELDS = ("job_id", "stage", "duration_ms", "status", "error_code", "error_message")


class JsonFormatter(logging.Formatter):
    """把日志输出为单行 JSON。"""

    def format(self, record: logging.LogRecord) -> str:
        data: dict[str, object] = {
            "ts": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        for field in STRUCTURED_FIELDS:
            value = getattr(record, field, None)
            if value is not None:
                data[field] = value
        if record.exc_info:
            data["exception"] = self.formatException(record.exc_info)
        return json.dumps(data, ensure_ascii=False)


def configure_logging(level: int = logging.INFO) -> None:
    """配置根 logger，重复调用不会叠加 handler。"""
    root = logging.getLogger()
    if any(getattr(handler, "_trip_planner_json", False) for handler in root.handlers):
        root.setLevel(level)
        return

    handler = logging.StreamHandler()
    handler.setFormatter(JsonFormatter())
    handler._trip_planner_json = True  # type: ignore[attr-defined]
    root.handlers = [handler]
    root.setLevel(level)


def log_event(logger: logging.Logger, message: str, **fields: object) -> None:
    """带结构化字段写一条 info 日志。"""
    logger.info(message, extra=fields)
