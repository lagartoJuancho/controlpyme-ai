import { currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

import { getActiveCompanyPlaceholder } from "../../lib/active-company";

export default async function WorkspacePage() {
  const user = await currentUser();

  if (!user) {
    redirect("/sign-in");
  }

  const activeCompany = getActiveCompanyPlaceholder(user.id);

  return (
    <div>
      <p style={{ color: "#475569", marginTop: 0 }}>Protected workspace</p>
      <h1 style={{ fontSize: "2rem", margin: "8px 0 16px" }}>
        {activeCompany.activeCompanyName}
      </h1>
      <p style={{ maxWidth: "680px" }}>
        This is the authenticated workspace shell for the MVP. It uses one active company
        placeholder now and keeps the User to CompanyMembership to Company concept explicit for
        future multi-company support.
      </p>

      <dl
        style={{
          background: "#ffffff",
          border: "1px solid #e2e8f0",
          borderRadius: "12px",
          display: "grid",
          gap: "12px",
          marginTop: "24px",
          padding: "24px",
        }}
      >
        <div>
          <dt style={{ color: "#64748b" }}>activeCompanyId</dt>
          <dd style={{ margin: 0 }}>{activeCompany.activeCompanyId}</dd>
        </div>
        <div>
          <dt style={{ color: "#64748b" }}>activeCompanyName</dt>
          <dd style={{ margin: 0 }}>{activeCompany.activeCompanyName}</dd>
        </div>
        <div>
          <dt style={{ color: "#64748b" }}>Membership source</dt>
          <dd style={{ margin: 0 }}>{activeCompany.source}</dd>
        </div>
      </dl>
    </div>
  );
}
