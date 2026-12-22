import pytest

from app.core import ratelimit


@pytest.fixture(autouse=True)
def _reset_rate_limits():
    for limiter in ratelimit.ALL:
        limiter.reset()
    yield
