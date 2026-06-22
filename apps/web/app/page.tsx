import { SignInButton, UserButton } from "@clerk/nextjs";
import { currentUser } from "@clerk/nextjs/server";
import Link from "next/link";

export default async function HomePage() {
  const user = await currentUser();

  return (
    <main style={{ margin: "0 auto", maxWidth: "720px", padding: "64px 24px" }}>
      <header>
        <p style={{ color: "#475569", margin: 0 }}>ControlPyme AI</p>
        <h1 style={{ fontSize: "2.5rem", lineHeight: 1.1, margin: "12px 0" }}>
          Financial workspace for daily pyme visibility.
        </h1>
        <p style={{ color: "#475569", fontSize: "1.125rem" }}>
          This public entry point keeps authentication separate from the protected workspace
          shell.
        </p>
      </header>

      <section style={{ display: "flex", gap: "16px", marginTop: "32px" }}>
        {user ? (
          <>
            <Link href="/workspace">Open workspace</Link>
            <UserButton />
          </>
        ) : (
          <SignInButton mode="modal">
            <button type="button">Sign in</button>
          </SignInButton>
        )}
      </section>
    </main>
  );
}
