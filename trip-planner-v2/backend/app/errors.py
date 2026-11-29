"""业务异常与统一错误。"""


class ApiError(Exception):
    """可以映射为 HTTP 错误的业务异常。"""

    def __init__(self, status_code: int, code: str, message: str) -> None:
        self.status_code = status_code
        self.code = code
        self.message = message
        super().__init__(message)


class AmapError(Exception):
    """高德接口调用失败。"""


class LlmError(Exception):
    """LLM 调用或结果校验失败。"""
