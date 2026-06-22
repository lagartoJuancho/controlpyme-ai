from sqlalchemy import Enum, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from controlpyme_api.database.base import Base, TimestampMixin, UuidPrimaryKeyMixin
from controlpyme_api.models.enums import CompanyStatus, enum_values


class Company(UuidPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "companies"

    name: Mapped[str] = mapped_column(String(255), nullable=False)
    status: Mapped[CompanyStatus] = mapped_column(
        Enum(CompanyStatus, name="company_status", values_callable=enum_values),
        nullable=False,
    )

    memberships = relationship("CompanyMembership", back_populates="company")
    source_documents = relationship("SourceDocument", back_populates="company")
