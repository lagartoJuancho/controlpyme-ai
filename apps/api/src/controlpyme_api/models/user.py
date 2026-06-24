from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from controlpyme_api.database.base import Base, TimestampMixin, UuidPrimaryKeyMixin


class User(UuidPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "users"

    clerk_user_id: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    email: Mapped[str] = mapped_column(String(320), nullable=False)
    display_name: Mapped[str | None] = mapped_column(String(255), nullable=True)

    memberships = relationship("CompanyMembership", back_populates="user")
    uploaded_source_documents = relationship(
        "SourceDocument",
        back_populates="uploaded_by_user",
        foreign_keys="SourceDocument.uploaded_by_user_id",
    )
