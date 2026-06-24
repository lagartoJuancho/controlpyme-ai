import { UserButton } from "@clerk/nextjs";
import { currentUser } from "@clerk/nextjs/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import {
  activeCompanySecurityNote,
  getActiveCompanyPlaceholder,
} from "../../lib/active-company";

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  const user = await currentUser();

  if (!user) {
    redirect("/sign-in");
  }

  const activeCompany = getActiveCompanyPlaceholder(user.id);
  const userIdentifier =
    user.primaryEmailAddress?.emailAddress ?? user.username ?? user.fullName ?? user.id;

  return (
    <main style={{ minHeight: "100vh", background: "#f8fafc", color: "#0f172a" }}>
      <header
        style={{
          alignItems: "center",
          background: "#ffffff",
          borderBottom: "1px solid #e2e8f0",
          display: "flex",
          justifyContent: "space-between",
          padding: "16px 24px",
        }}
      >
        <div>
          <Link href="/workspace" style={{ color: "#0f172a", fontWeight: 700 }}>
            ControlPyme AI
          </Link>
          <p style={{ color: "#64748b", margin: "4px 0 0" }}>
            Active company: {activeCompany.activeCompanyName}
          </p>
        </div>

        <div style={{ alignItems: "center", display: "flex", gap: "12px" }}>
          <span style={{ color: "#475569" }}>{userIdentifier}</span>
          <UserButton />
        </div>
      </header>

      <div style={{ display: "grid", gridTemplateColumns: "240px 1fr", minHeight: "100%" }}>
        <aside
          aria-label="Future workspace navigation"
          style={{
            borderRight: "1px solid #e2e8f0",
            padding: "24px",
          }}
        >
          <p style={{ color: "#64748b", fontSize: "0.875rem", marginTop: 0 }}>Navigation</p>
          <ul style={{ lineHeight: 2, listStyle: "none", padding: 0 }}>
            <li>
              <Link href="/workspace">Workspace home</Link>
            </li>
            <li>
              <Link href="/workspace/upload">Manual upload</Link>
            </li>
            <li>
              <Link href="/workspace/review">Review queue</Link>
            </li>
            <li>Dashboard placeholder</li>
          </ul>
        </aside>

        <section style={{ padding: "32px" }}>
          {children}

          <p style={{ color: "#64748b", fontSize: "0.875rem", marginTop: "32px" }}>
            {activeCompanySecurityNote}
          </p>
        </section>
      </div>
    </main>
  );
}
