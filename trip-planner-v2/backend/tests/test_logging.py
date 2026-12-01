"""结构化日志格式测试。"""

import json
import logging

from app.logging_config import JsonFormatter


def test_json_formatter_includes_structured_fields():
    record = logging.LogRecord(
        "app.services.planner",
        logging.INFO,
        __file__,
        10,
        "stage",
        (),
        None,
    )
    record.job_id = "job-1"
    record.stage = "planning"
    record.duration_ms = 1234
    record.status = "ok"

    data = json.loads(JsonFormatter().format(record))

    assert data["level"] == "INFO"
    assert data["logger"] == "app.services.planner"
    assert data["message"] == "stage"
    assert data["job_id"] == "job-1"
    assert data["stage"] == "planning"
    assert data["duration_ms"] == 1234
    assert data["status"] == "ok"
    assert "error_code" not in data


def test_json_formatter_includes_error_code():
    record = logging.LogRecord(
        "app.services.planner",
        logging.INFO,
        __file__,
        10,
        "job_failed",
        (),
        None,
    )
    record.job_id = "job-2"
    record.status = "failed"
    record.error_code = "PLAN_FAILED"
    record.error_message = "模型返回的 JSON 无法解析"

    data = json.loads(JsonFormatter().format(record))

    assert data["job_id"] == "job-2"
    assert data["status"] == "failed"
    assert data["error_code"] == "PLAN_FAILED"
    assert data["error_message"] == "模型返回的 JSON 无法解析"
