from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from controlpyme_api.config.settings import Settings, get_settings
from controlpyme_api.models.company import Company
from controlpyme_api.models.company_membership import CompanyMembership
from controlpyme_api.models.enums import CompanyStatus, MembershipRole, MembershipStatus
from controlpyme_api.models.user import User


class ActiveContextUnavailableError(RuntimeError):
    pass


@dataclass(frozen=True)
class ActiveContext:
    user: User
    company: Company
    membership: CompanyMembership


def is_dev_bootstrap_allowed(settings: Settings) -> bool:
    return settings.dev_bootstrap_enabled or settings.environment == "local"


def resolve_active_context(
    session: Session,
    settings: Settings | None = None,
) -> ActiveContext:
    active_settings = settings or get_settings()
    if not is_dev_bootstrap_allowed(active_settings):
        raise ActiveContextUnavailableError("active_context_not_available")

    return resolve_dev_bootstrap_context(session=session, settings=active_settings)


def resolve_dev_bootstrap_context(session: Session, settings: Settings) -> ActiveContext:
    """Temporary local-only context until Clerk JWT and membership resolution exist."""
    user = session.scalar(
        select(User).where(User.clerk_user_id == settings.dev_bootstrap_clerk_user_id)
    )
    if user is None:
        user = User(
            clerk_user_id=settings.dev_bootstrap_clerk_user_id,
            email=settings.dev_bootstrap_user_email,
            display_name="Local Dev User",
        )
        session.add(user)
        session.flush()

    company = session.scalar(
        select(Company).where(Company.name == settings.dev_bootstrap_company_name)
    )
    if company is None:
        company = Company(
            name=settings.dev_bootstrap_company_name,
            status=CompanyStatus.ACTIVE,
        )
        session.add(company)
        session.flush()

    membership = session.scalar(
        select(CompanyMembership).where(
            CompanyMembership.user_id == user.id,
            CompanyMembership.company_id == company.id,
        )
    )
    if membership is None:
        membership = CompanyMembership(
            user_id=user.id,
            company_id=company.id,
            role=MembershipRole.OWNER,
            status=MembershipStatus.ACTIVE,
        )
        session.add(membership)
        session.flush()

    if membership.status != MembershipStatus.ACTIVE or company.status != CompanyStatus.ACTIVE:
        raise ActiveContextUnavailableError("active_context_not_available")

    return ActiveContext(user=user, company=company, membership=membership)
