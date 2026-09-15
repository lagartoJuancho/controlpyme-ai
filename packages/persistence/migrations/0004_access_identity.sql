-- EP-14-004 / #64: Access identity persistence foundation
-- Workspace/User/Membership model WITHOUT WorkOS runtime, sessions, ActorContext, or RLS
-- Baseline: D-ARCH-240/241/242/243/244/272/348/349, C-ARCH-003, C-ARCH-008

CREATE SCHEMA IF NOT EXISTS "access";

-- Membership role enum (D-ARCH-244)
DO $$ BEGIN
  CREATE TYPE "access"."membership_role" AS ENUM('ADMIN', 'OPERATOR', 'SELLER', 'OWNER');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Membership status/lifecycle enum (D-ARCH-272)
DO $$ BEGIN
  CREATE TYPE "access"."membership_status" AS ENUM('INVITED', 'ACTIVE', 'SUSPENDED', 'DEACTIVATED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Workspace: tenant boundary and WorkOS Organization mapping (D-ARCH-349, C-ARCH-008)
CREATE TABLE IF NOT EXISTS "access"."workspace" (
  "id" uuid PRIMARY KEY NOT NULL,
  "name" text NOT NULL,
  "workos_organization_id" text NOT NULL UNIQUE,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

-- User: identity authenticated by WorkOS (D-ARCH-241, D-ARCH-242, D-ARCH-348)
CREATE TABLE IF NOT EXISTS "access"."user" (
  "id" uuid PRIMARY KEY NOT NULL,
  "workos_user_id" text NOT NULL UNIQUE,
  "email" text NOT NULL,
  "name" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

-- Membership: User ↔ Workspace relation with role, lifecycle, and authorization_version
-- (D-ARCH-242/244/247/252/272/350)
CREATE TABLE IF NOT EXISTS "access"."membership" (
  "workspace_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "role" "access"."membership_role" NOT NULL,
  "status" "access"."membership_status" DEFAULT 'INVITED' NOT NULL,
  "authorization_version" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "membership_pkey" PRIMARY KEY("workspace_id", "user_id")
);

-- Foreign keys: cascade on delete to maintain referential integrity
ALTER TABLE "access"."membership" ADD CONSTRAINT "membership_workspace_id_workspace_id_fk" 
  FOREIGN KEY ("workspace_id") REFERENCES "access"."workspace"("id") ON DELETE cascade ON UPDATE no action;

ALTER TABLE "access"."membership" ADD CONSTRAINT "membership_user_id_user_id_fk" 
  FOREIGN KEY ("user_id") REFERENCES "access"."user"("id") ON DELETE cascade ON UPDATE no action;

-- Indexes for efficient queries
-- Tenant-leading index for workspace-scoped membership queries
CREATE INDEX IF NOT EXISTS "membership_workspace_idx" ON "access"."membership" ("workspace_id");

-- User-leading index for cross-workspace user membership queries
CREATE INDEX IF NOT EXISTS "membership_user_idx" ON "access"."membership" ("user_id");
