"""add artists and rules to events

Revision ID: fa4fd9feebe4
Revises: 985887be9f38
Create Date: 2026-12-16 13:07:39.262248

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'fa4fd9feebe4'
down_revision: Union[str, Sequence[str], None] = '985887be9f38'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("events", sa.Column("artists", sa.JSON(), nullable=False, server_default=sa.text("'[]'")))
    op.add_column("events", sa.Column("rules", sa.JSON(), nullable=False, server_default=sa.text("'[]'")))


def downgrade() -> None:
    op.drop_column("events", "rules")
    op.drop_column("events", "artists")
