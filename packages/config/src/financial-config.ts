/**
 * D-ARCH-314: financial configuration is a separate surface from env/runtime config.
 * #14 does not load VAT, commission, allocation, cash or forecast settings.
 */
export type FinancialRuntimeConfig = {
  readonly loaded: false;
};

export const financialRuntimeConfig: FinancialRuntimeConfig = {
  loaded: false,
};
