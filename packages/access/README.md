# @controlpyme/access

WorkOS AuthKit authenticates. ControlPyme authorizes from PostgreSQL.

## Login

`GET /auth/login` starts AuthKit with `state` and PKCE (`S256`). The callback rejects a missing or mismatched `state` before it creates a session. The browser receives an HttpOnly `cpy_session` cookie and an HttpOnly `cpy_csrf` cookie. Logout (`POST /auth/logout`) requires the CSRF token in `x-csrf-token`. The SPA may hold that token in memory. It is not a provider credential and it does not belong in `localStorage`.

Provider access tokens are not stored. `external_session_id` is the WorkOS session id (`sid`) when the token payload contains one, and null otherwise.

## Authorization

`SessionService.validateSession` rebuilds `ActorContext` from the current Membership. A role selects a closed M0 capability set (`session.use`, `access.membership.read`, `access.membership.mutate`). Checks use that set and the scope, not the role name. `ADMIN` is not a wildcard. Unknown capabilities are denied.

`OPERATOR` and `OWNER` can hold a session. They cannot read or change memberships. `SELLER` receives seller scope only when a resolver returns exactly one seller id. `parties.seller` stores that association. `FailClosedSellerScopeResolver` does not read it, so a seller session still grants no seller-scoped access until a caller injects the lookup.

A request workspace id is accepted only when it is the actor workspace. A different id is unauthorized. A malformed or contradictory id is domain-invalid. `authorization_version` is compared on every validation; a stale context is rejected and is not repaired by this package. Membership mutations remain in the persistence commands.

MFA and step-up are not attested. `authAssurance.level` is `session`.

## Invitations

Controlled invitation onboarding (D-ARCH-243) is not part of #65. There is no open enterprise self-signup. A WorkOS user without exactly one persisted Membership fails closed. Invitation acceptance stays a later issue.

## Secrets

The WorkOS API key and the Postgres password are `SecretReference` values from `@controlpyme/config`. This package does not read `WORKOS_API_KEY`, `DATABASE_URL`, or `POSTGRES_PASSWORD`. Outside `APP_ENV=test`, missing WorkOS configuration fails closed. `FakeWorkOSClient` is only for tests. `APP_ENV=local` with `CPY_LOCAL_DEV_AUTH=true` is a separate opt-in in the API: it still creates a real session and is rejected in every other environment.

AWS Secrets Manager retrieval is not implemented here. Until a resolver is supplied, production boot fails closed.
