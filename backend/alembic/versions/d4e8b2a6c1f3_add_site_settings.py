"""add site_settings

Revision ID: d4e8b2a6c1f3
Revises: c3a1d9e7b5f2
"""
import sqlalchemy as sa
from alembic import op

revision = "d4e8b2a6c1f3"
down_revision = "c3a1d9e7b5f2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "site_settings",
        sa.Column("key", sa.String(64), primary_key=True),
        sa.Column("value", sa.JSON(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("site_settings")
