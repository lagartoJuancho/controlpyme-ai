-- Runtime DB role setup for tenant-safe PostgreSQL access (D-ARCH-411, EP-14-004 / #67)
--
-- This script creates a restricted runtime role for application connection pools.
-- It is NOT part of the standard migration chain (migrations are executed with elevated
-- privileges). This script should be run once during database provisioning/setup.
--
-- Role requirements (D-ARCH-411, INV-SEC-031/032/033):
-- 1. NOT owner of any schemas or tables
-- 2. NOT superuser
-- 3. NOT granted BYPASSRLS (Row-Level Security bypass) privilege
-- 4. CAN connect to database
-- 5. CAN use schemas
-- 6. CAN read/write tables; RLS (#68) hides other workspaces and a missing setting
--
-- Baseline: D-ARCH-411, C-ARCH-003, C-ARCH-008
-- Related: #68 (RLS policies), #65 (WorkOS sessions), #66 (ActorContext)

-- ============================================================================
-- Role creation
-- ============================================================================

-- Create runtime role (if not exists)
-- Password should be set separately via secure credential management
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'controlpyme_runtime') THEN
    -- Create role without superuser, createdb, or createrole privileges
    CREATE ROLE controlpyme_runtime WITH
      LOGIN
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOREPLICATION
      INHERIT
      -- Password must be set via ALTER ROLE or during provisioning
      PASSWORD NULL;
    
    RAISE NOTICE 'Created role controlpyme_runtime';
  ELSE
    RAISE NOTICE 'Role controlpyme_runtime already exists';
  END IF;
END
$$;

-- Explicitly ensure NO BYPASSRLS privilege
-- (BYPASSRLS allows bypassing Row-Level Security policies; forbidden by D-ARCH-411)
ALTER ROLE controlpyme_runtime WITH NOBYPASSRLS;

-- ============================================================================
-- Database and schema permissions
-- ============================================================================

-- Grant connection to database
GRANT CONNECT ON DATABASE controlpyme TO controlpyme_runtime;

-- Grant USAGE on all existing logical and platform schemas
-- (USAGE allows role to access objects in schema; does not grant object permissions)
-- Only grants on schemas that actually exist to avoid errors during early migrations
DO $$
DECLARE
  target_schema TEXT;
  schemas TEXT[] := ARRAY[
    'access', 'organization', 'parties', 'sales', 'expenses', 'treasury',
    'documents', 'reconciliation', 'commissions', 'tax', 'ai', 'imports',
    'audit', 'system', 'channels', 'projections', 'persistence'
  ];
BEGIN
  FOREACH target_schema IN ARRAY schemas
  LOOP
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = target_schema) THEN
      EXECUTE format('GRANT USAGE ON SCHEMA %I TO controlpyme_runtime', target_schema);
      RAISE NOTICE 'Granted USAGE on schema %', target_schema;
    END IF;
  END LOOP;
END
$$;

-- ============================================================================
-- Table permissions (current and future)
-- ============================================================================

-- Grant SELECT, INSERT, UPDATE, DELETE on all existing tables in schemas
-- These are the standard CRUD operations needed for application logic
DO $$
DECLARE
  target_schema TEXT;
  schemas TEXT[] := ARRAY[
    'access', 'organization', 'parties', 'sales', 'expenses', 'treasury',
    'documents', 'reconciliation', 'commissions', 'tax', 'ai', 'imports',
    'audit', 'system', 'channels', 'projections', 'persistence'
  ];
BEGIN
  FOREACH target_schema IN ARRAY schemas
  LOOP
    -- Check if schema exists before granting
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = target_schema) THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA %I TO controlpyme_runtime', target_schema);
      RAISE NOTICE 'Granted table permissions on schema %', target_schema;
    END IF;
  END LOOP;
END
$$;

-- Grant USAGE, SELECT on all existing sequences (for SERIAL/generated columns)
DO $$
DECLARE
  target_schema TEXT;
  schemas TEXT[] := ARRAY[
    'access', 'organization', 'parties', 'sales', 'expenses', 'treasury',
    'documents', 'reconciliation', 'commissions', 'tax', 'ai', 'imports',
    'audit', 'system', 'channels', 'projections', 'persistence'
  ];
BEGIN
  FOREACH target_schema IN ARRAY schemas
  LOOP
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = target_schema) THEN
      EXECUTE format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA %I TO controlpyme_runtime', target_schema);
    END IF;
  END LOOP;
END
$$;

-- Alter default privileges so future tables/sequences are automatically accessible
-- This ensures new migrations create objects that controlpyme_runtime can access
DO $$
DECLARE
  target_schema TEXT;
  schemas TEXT[] := ARRAY[
    'access', 'organization', 'parties', 'sales', 'expenses', 'treasury',
    'documents', 'reconciliation', 'commissions', 'tax', 'ai', 'imports',
    'audit', 'system', 'channels', 'projections', 'persistence'
  ];
BEGIN
  FOREACH target_schema IN ARRAY schemas
  LOOP
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = target_schema) THEN
      -- Future tables
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO controlpyme_runtime', target_schema);
      -- Future sequences
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I GRANT USAGE, SELECT ON SEQUENCES TO controlpyme_runtime', target_schema);
    END IF;
  END LOOP;
END
$$;

-- ============================================================================
-- Pre-tenant functions (#68). Fixed predicates; not a general RLS bypass.
-- The definer role is NOLOGIN and is not granted to this runtime role.
-- ============================================================================

GRANT USAGE ON SCHEMA parties TO controlpyme_auth_definer;
GRANT SELECT, INSERT, UPDATE ON TABLE access.workspace_invitation TO controlpyme_auth_definer;
GRANT SELECT, INSERT, UPDATE ON TABLE access.membership TO controlpyme_auth_definer;
GRANT SELECT, INSERT ON TABLE access."user" TO controlpyme_auth_definer;
GRANT SELECT, INSERT, UPDATE ON TABLE parties.seller TO controlpyme_auth_definer;
GRANT SELECT, INSERT ON TABLE parties.party TO controlpyme_auth_definer;

GRANT EXECUTE ON FUNCTION
  access.accept_workspace_invitation(uuid, text, text, text, text),
  access.create_workspace_invitation(uuid, uuid, text, text, text, text, uuid, uuid),
  access.list_workspace_invitations(uuid),
  access.list_workspace_members(uuid),
  access.revoke_workspace_invitation(uuid, uuid),
  access.set_workspace_member_role(uuid, uuid, text),
  access.set_workspace_member_status(uuid, uuid, text),
  access.lookup_session_by_token_hash(text),
  access.insert_session(uuid, text, uuid, uuid, text, timestamptz, integer, timestamptz, timestamptz, timestamptz, timestamptz),
  access.touch_session(uuid, timestamptz),
  access.revoke_session(uuid, timestamptz),
  access.revoke_sessions_for_user(uuid, timestamptz),
  access.delete_expired_sessions(timestamptz),
  access.lookup_user_by_workos_user_id(text),
  access.lookup_workspace_by_workos_organization_id(text),
  access.lookup_workspace_by_id(uuid),
  access.lookup_membership(uuid, uuid)
TO controlpyme_runtime;

-- ============================================================================
-- Verification queries (for manual inspection)
-- ============================================================================

-- Verify role attributes
SELECT
  rolname,
  rolsuper AS is_superuser,
  rolcreatedb AS can_create_db,
  rolcreaterole AS can_create_role,
  rolcanlogin AS can_login,
  rolreplication AS can_replicate,
  rolbypassrls AS can_bypass_rls
FROM pg_roles
WHERE rolname = 'controlpyme_runtime';

-- Expected output:
-- rolname              | is_superuser | can_create_db | can_create_role | can_login | can_replicate | can_bypass_rls
-- controlpyme_runtime  | f            | f             | f               | t         | f             | f

-- Verify schema USAGE permissions using PostgreSQL-native function
-- Check each schema that should have been granted USAGE
DO $$
DECLARE
  target_schema TEXT;
  schemas TEXT[] := ARRAY[
    'access', 'organization', 'parties', 'sales', 'expenses', 'treasury',
    'documents', 'reconciliation', 'commissions', 'tax', 'ai', 'imports',
    'audit', 'system', 'channels', 'projections', 'persistence'
  ];
  has_usage BOOLEAN;
  schema_exists BOOLEAN;
BEGIN
  RAISE NOTICE 'Verifying USAGE privileges for controlpyme_runtime:';
  FOREACH target_schema IN ARRAY schemas
  LOOP
    SELECT EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = target_schema) INTO schema_exists;
    IF schema_exists THEN
      has_usage := has_schema_privilege('controlpyme_runtime', target_schema, 'USAGE');
      RAISE NOTICE 'Schema %: USAGE = %', target_schema, has_usage;
      IF NOT has_usage THEN
        RAISE EXCEPTION 'controlpyme_runtime missing USAGE on schema %', target_schema;
      END IF;
    END IF;
  END LOOP;
END
$$;

-- ============================================================================
-- Production deployment notes
-- ============================================================================

-- 1. This script should be executed ONCE during initial database setup,
--    AFTER migrations have created the schemas and tables.
--
-- 2. Credentials (D-ARCH-264, D-ARCH-358, @controlpyme/config):
--    PASSWORD NULL is intentional. This script must not embed a password.
--    @controlpyme/config rejects POSTGRES_PASSWORD and DATABASE_URL. Outside tests the
--    application pool user is controlpyme_runtime and the password is only the
--    SecretReference POSTGRES_PASSWORD_SECRET_REF (PostgresRuntimeConfig.password).
--    Resolving that reference and applying it to the role is production provisioning
--    (RDS/IAM/Secrets Manager) and is out of scope for #67. Until that adapter exists,
--    password authentication for controlpyme_runtime fails closed.
--    Harness and integration tests connect as the elevated owner via
--    resolveHarnessConnectionString. That path is test-only.
--
-- 3. Connection roles:
--    - Migration runner: elevated role (e.g. controlpyme owner or postgres)
--    - Application pool (apps/api, apps/worker, apps/scheduler): controlpyme_runtime
--
-- 4. RLS (#68) is in migration 0006. This role is subject to it. The pre-tenant
--    functions above are the only EXECUTE grants, and each one names a single key.
--
-- 5. Re-running this script is safe (idempotent DO blocks) and does not set a password.
--
-- 6. Pre-tenant seam: session lookup and identity resolution must not use
--    TenantDbContext. They call the functions granted above. This script does not
--    grant the definer role and does not grant BYPASSRLS to controlpyme_runtime.
