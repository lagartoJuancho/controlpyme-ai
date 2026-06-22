from uuid import UUID

from sqlalchemy import Enum, ForeignKey, Index, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID as PostgresUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from controlpyme_api.database.base import Base, TimestampMixin, UuidPrimaryKeyMixin
from controlpyme_api.models.enums import MembershipRole, MembershipStatus, enum_values


class CompanyMembership(UuidPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "company_memberships"
    __table_args__ = (
        UniqueConstraint("user_id", "company_id", name="uq_company_memberships_user_company"),
        Index("ix_company_memberships_company_id", "company_id"),
        Index("ix_company_memberships_user_id", "user_id"),
    )

    company_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("companies.id"),
        nullable=False,
    )
    user_id: Mapped[UUID] = mapped_column(
        PostgresUUID(as_uuid=True),
        ForeignKey("users.id"),
        nullable=False,
    )
    role: Mapped[MembershipRole] = mapped_column(
        Enum(MembershipRole, name="membership_role", values_callable=enum_values),
        nullable=False,
    )
    status: Mapped[MembershipStatus] = mapped_column(
        Enum(MembershipStatus, name="membership_status", values_callable=enum_values),
        nullable=False,
    )

    company = relationship("Company", back_populates="memberships")
    user = relationship("User", back_populates="memberships")
