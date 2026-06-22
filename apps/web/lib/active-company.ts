export type CompanyMembershipPlaceholder = {
  userId: string;
  companyId: string;
  role: "owner";
  status: "active";
};

export type ActiveCompanyPlaceholder = {
  activeCompanyId: string;
  activeCompanyName: string;
  membership: CompanyMembershipPlaceholder;
  source: "mvp-placeholder";
};

const MVP_ACTIVE_COMPANY_ID = "company_mvp_placeholder";
const MVP_ACTIVE_COMPANY_NAME = "ControlPyme AI Pilot Company";

export function getActiveCompanyPlaceholder(userId: string): ActiveCompanyPlaceholder {
  return {
    activeCompanyId: MVP_ACTIVE_COMPANY_ID,
    activeCompanyName: MVP_ACTIVE_COMPANY_NAME,
    membership: {
      userId,
      companyId: MVP_ACTIVE_COMPANY_ID,
      role: "owner",
      status: "active",
    },
    source: "mvp-placeholder",
  };
}

export const activeCompanySecurityNote =
  "The MVP active company is a Web placeholder only. Future API writes must resolve and validate company membership server-side instead of trusting a client-submitted company_id.";
