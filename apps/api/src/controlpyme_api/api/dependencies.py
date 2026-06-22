from collections.abc import Generator

from sqlalchemy.orm import Session

from controlpyme_api.database.session import get_db_session


def get_db() -> Generator[Session]:
    session = get_db_session()
    try:
        yield session
    finally:
        session.close()
