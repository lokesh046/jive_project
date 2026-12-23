"""Add per-event WhatsApp and call numbers (empty = no button)."""
import sqlalchemy as sa
from alembic import op

revision = "a7c3d9e5f1b2"
down_revision = "f6b2c8d4e0a1"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("events", sa.Column("whatsapp_number", sa.String(20), nullable=False, server_default=""))
    op.add_column("events", sa.Column("call_number", sa.String(20), nullable=False, server_default=""))


def downgrade() -> None:
    op.drop_column("events", "call_number")
    op.drop_column("events", "whatsapp_number")
