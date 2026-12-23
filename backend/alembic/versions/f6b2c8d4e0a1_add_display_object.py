"""Add per-event showcase object, keeping existing events as CDs."""
import sqlalchemy as sa
from alembic import op

revision = "f6b2c8d4e0a1"
down_revision = "e5f1a7c3b9d2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("events", sa.Column("display_object", sa.String(20), nullable=False, server_default="cd"))


def downgrade() -> None:
    op.drop_column("events", "display_object")
