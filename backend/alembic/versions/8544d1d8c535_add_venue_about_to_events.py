"""add venue_about to events

Revision ID: 8544d1d8c535
Revises: 649e002211de
Create Date: 2026-12-16 13:55:43.016782

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '8544d1d8c535'
down_revision: Union[str, Sequence[str], None] = '649e002211de'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("events", sa.Column("venue_about", sa.Text(), nullable=False, server_default=""))


def downgrade() -> None:
    op.drop_column("events", "venue_about")
