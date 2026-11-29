"""测试共享 fixture。"""

import pytest
from fastapi.testclient import TestClient

from app.deps import store
from app.main import app


@pytest.fixture
def client():
    store._jobs.clear()
    with TestClient(app) as test_client:
        yield test_client
    store._jobs.clear()
