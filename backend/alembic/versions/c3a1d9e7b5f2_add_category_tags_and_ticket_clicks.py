"""add category, tags and ticket_clicks to events

Revision ID: c3a1d9e7b5f2
Revises: 8544d1d8c535
Create Date: 2026-12-16 18:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "c3a1d9e7b5f2"
down_revision: Union[str, Sequence[str], None] = "8544d1d8c535"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("events", sa.Column("category", sa.String(length=50), nullable=False, server_default=""))
    op.add_column("events", sa.Column("tags", sa.JSON(), nullable=False, server_default=sa.text("'[]'")))
    op.add_column("events", sa.Column("ticket_clicks", sa.Integer(), nullable=False, server_default="0"))


def downgrade() -> None:
    op.drop_column("events", "ticket_clicks")
    op.drop_column("events", "tags")
    op.drop_column("events", "category")
