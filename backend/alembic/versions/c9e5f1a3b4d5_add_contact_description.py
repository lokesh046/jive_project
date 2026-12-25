"""Add the optional description to contact messages."""
import sqlalchemy as sa
from alembic import op

revision = "c9e5f1a3b4d5"
down_revision = "b8d4e0f2a3c4"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("contact_messages", sa.Column("message", sa.Text(), nullable=False, server_default=""))


def downgrade() -> None:
    op.drop_column("contact_messages", "message")
