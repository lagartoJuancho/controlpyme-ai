# @controlpyme/access

WorkOS AuthKit authenticates. ControlPyme authorizes from PostgreSQL.

## Login

`GET /auth/login` starts AuthKit with `state` and PKCE (`S256`). The callback rejects a missing or mismatched `state` before it creates a session. The browser receives an HttpOnly `cpy_session` cookie and an HttpOnly `cpy_csrf` cookie. Logout (`POST /auth/logout`) requires the CSRF token in `x-csrf-token`. The SPA may hold that token in memory. It is not a provider credential and it does not belong in `localStorage`.

Provider access tokens are not stored. `external_session_id` is the WorkOS session id (`sid`) when the token payload contains one, and null otherwise.

## Invitations

Controlled invitation onboarding (D-ARCH-243) is not part of #65. There is no open enterprise self-signup. A WorkOS user without exactly one persisted Membership fails closed. Invitation acceptance stays a later issue.

## Secrets

The WorkOS API key and the Postgres password are `SecretReference` values from `@controlpyme/config`. This package does not read `WORKOS_API_KEY`, `DATABASE_URL`, or `POSTGRES_PASSWORD`. Outside `APP_ENV=test`, missing WorkOS configuration fails closed. `FakeWorkOSClient` is only for tests.

AWS Secrets Manager retrieval is not implemented here. Until a resolver is supplied, production boot fails closed.
