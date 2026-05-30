"""${message}

Revision ID: ${up_revision}
Revises: ${down_revision | comma,n}
Create Date: ${create_date}

© 2025 Nikhil Jha — PROPRIETARY & CONFIDENTIAL
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa
${imports if imports else ""}

revision: str = ${repr(up_revision)}
down_revision: str | tuple | None = ${repr(down_revision)}
branch_labels: str | tuple | None = ${repr(branch_labels)}
depends_on: str | tuple | None = ${repr(depends_on)}


def upgrade() -> None:
    ${upgrades if upgrades else "pass"}


def downgrade() -> None:
    ${downgrades if downgrades else "pass"}
