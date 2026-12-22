"""add venue_captions to events

Revision ID: e5f1a7c3b9d2
Revises: d4e8b2a6c1f3
"""
import sqlalchemy as sa
from alembic import op

revision = "e5f1a7c3b9d2"
down_revision = "d4e8b2a6c1f3"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("events", sa.Column("venue_captions", sa.JSON(), nullable=False, server_default=sa.text("'[]'")))


def downgrade() -> None:
    op.drop_column("events", "venue_captions")
