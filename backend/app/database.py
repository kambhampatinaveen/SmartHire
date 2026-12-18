from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.config import build_db_ssl_context, get_settings, normalize_async_database_url


class Base(DeclarativeBase):
    pass


settings = get_settings()
db_url, _ = normalize_async_database_url(settings.database_url)

connect_args: dict = {}
ssl_ctx = build_db_ssl_context(settings.database_url, settings.database_ssl_root_cert)
if ssl_ctx is not None:
    connect_args["ssl"] = ssl_ctx

engine = create_async_engine(
    db_url,
    echo=False,
    pool_pre_ping=True,
    connect_args=connect_args,
)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        yield session
