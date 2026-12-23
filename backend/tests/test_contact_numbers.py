import pytest
from pydantic import ValidationError

from app.schemas.event import EventUpdate


@pytest.mark.parametrize("typed, stored", [
    ("+91 98765 43110", "+919876543110"),
    ("9876543110", "+919876543110"),
    ("91-98765-43110", "+919876543110"),
    ("", ""),
])
def test_numbers_are_tidied(typed, stored):
    assert EventUpdate(whatsapp_number=typed).whatsapp_number == stored


@pytest.mark.parametrize("bad", ["12345", "call me", "+91 98765 43110 ext 2", "javascript:alert(1)"])
def test_bad_numbers_are_refused(bad):
    with pytest.raises(ValidationError):
        EventUpdate(call_number=bad)
