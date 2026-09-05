/**
 * A pointer to a secret stored outside the process (D-ARCH-358).
 * The `id` is not the secret value. Retrieval via AWS Secrets Manager/KMS is out of scope for #14.
 */
export type SecretReference = {
  readonly kind: "secret-reference";
  readonly id: string;
  readonly destination: "aws-secrets-manager";
};

const SECRET_REFERENCE_ID = /^[a-z0-9][a-z0-9:._/-]{0,127}$/i;

export function createSecretReference(id: string): SecretReference {
  if (!SECRET_REFERENCE_ID.test(id)) {
    throw new Error(`Invalid secret reference id: ${id}`);
  }
  return {
    kind: "secret-reference",
    id,
    destination: "aws-secrets-manager",
  };
}

export function isSecretReference(value: unknown): value is SecretReference {
  return (
    typeof value === "object" &&
    value !== null &&
    "kind" in value &&
    value.kind === "secret-reference" &&
    "id" in value &&
    typeof value.id === "string" &&
    "destination" in value &&
    value.destination === "aws-secrets-manager"
  );
}
