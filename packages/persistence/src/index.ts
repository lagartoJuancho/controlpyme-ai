/**
 * Public entrypoint for @controlpyme/persistence.
 * Ownership: platform. Domain and Shared Kernel must not import this package.
 */
export const persistencePackage = {
  name: "@controlpyme/persistence",
  ownership: "platform",
  orm: "drizzle-orm",
  driver: "pg",
  postgresMajor: 18,
} as const;

export {
  advanceMembershipAuthorizationVersion,
  applyMigrations,
  assertPostgreSqlMajor18,
  createPersistenceClient,
  executeExplicitSql,
  migrationsFolder,
  type PersistenceClient,
  type PersistenceConnectionOptions,
} from "./client.js";
export {
  applyCanonicalLockOrder,
  assertOpenTransactionBlock,
  assertSessionIsolationReadCommitted,
  beginReadCommitted,
  canonicalLockOrder,
  commitTransaction,
  CONCURRENCY_PROBE_RELATION,
  DEFAULT_TRANSACTION_ISOLATION,
  isCanonicalLockOrder,
  isLockTimeoutError,
  lockIdKey,
  MissingLockTargetError,
  MixedLockIdTypeError,
  NonCanonicalLockOrderError,
  NoOpenTransactionError,
  qualifiedRelation,
  quoteQualifiedRelation,
  rollbackTransaction,
  selectForUpdateByIds,
  updateWithExpectedRowVersion,
  withTransactionClient,
  type CanonicalLockOrderPolicy,
  type LockId,
  type OptimisticLockConflict,
  type OptimisticLockUpdated,
  type OptimisticUpdateOptions,
  type OptimisticUpdateResult,
  type QualifiedRelation,
  type Queryable,
  type SelectForUpdateOptions,
  type TransactionIsolation,
} from "./locking/index.js";
export {
  exactRateFromRow,
  exactRateToBind,
  moneyFromRow,
  moneyToBind,
  type MoneyBind,
} from "./money-adapters.js";
export {
  amountMinorColumn,
  concurrencyProbe,
  currencyColumn,
  exactRateColumn,
  harnessProbe,
  isLogicalSchemaName,
  isPlatformSchemaName,
  LOGICAL_SCHEMAS,
  moneyRateProbe,
  PLATFORM_SCHEMAS,
  persistenceSchema,
  rowVersionColumn,
  TENANT_OWNED_OWNERSHIP,
  tenancyChild,
  tenancyParent,
  tenantLeadingIndex,
  tenantOwnedForeignKey,
  tenantOwnedPrimaryKey,
  // Access identity schema tables (#65)
  accessSchema,
  membership,
  membershipRoleEnum,
  membershipStatusEnum,
  session,
  user,
  workspace,
  type LogicalSchemaName,
  type PlatformSchemaName,
} from "./schema/index.js";
export { resolveHarnessConnectionString } from "./connection.js";
export {
  readTenantContext,
  type TenantContext,
  type TenantDbContextOptions,
  withTenantDbContext,
} from "./tenant-db-context.js";
export {
  checkDestructiveMigrations,
  readElevatedReviews,
  scanMigrationForDestructiveOperations,
  type DestructiveOperation,
  type DestructiveMigrationViolation,
  type ElevatedReview,
} from "./destructive-migration-policy.js";
export {
  applyMigrationsUpToTag,
  getAllMigrationTags,
  getPreviousMigrationTag,
  readMigrationJournal,
  type JournalEntry,
  type MigrationJournal,
} from "./migration-journal.js";
export {
  createStubSellerValidator,
  reactivateMembership,
  reinviteMembership,
  updateMembershipRole,
  updateMembershipRoleAndStatus,
  updateMembershipStatus,
  type MembershipMutationConflict,
  type MembershipMutationResult,
  type MembershipRole,
  type MembershipStatus,
  type SellerAssociationValidator,
} from "./membership-mutations.js";
