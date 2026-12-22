"""add venue_images to events

Revision ID: 649e002211de
Revises: fa4fd9feebe4
Create Date: 2026-12-16 13:10:33.699554

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '649e002211de'
down_revision: Union[str, Sequence[str], None] = 'fa4fd9feebe4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("events", sa.Column("venue_images", sa.JSON(), nullable=False, server_default=sa.text("'[]'")))


def downgrade() -> None:
    op.drop_column("events", "venue_images")
