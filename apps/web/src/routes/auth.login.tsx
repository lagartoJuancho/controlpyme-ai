import { createFileRoute } from "@tanstack/react-router";
import { Logo } from "../components/Logo.js";

export const Route = createFileRoute("/auth/login")({
  component: LocalLoginPage,
});

function LocalLoginPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#F8F5EF] px-4">
      <section className="w-full max-w-md rounded-2xl border border-[#E5E0D8] bg-white p-8">
        <Logo />
        <h1 className="mt-6 text-2xl font-semibold">Ingreso local</h1>
        <p className="mt-2 text-sm text-[#6B6578]">
          Este ingreso solo existe con APP_ENV=local y CPY_LOCAL_DEV_AUTH=true. La sesión, la cookie
          y el CSRF son los de producción.
        </p>
        <div className="mt-6 grid gap-2">
          <a
            href="/auth/login?as=admin"
            className="rounded-lg bg-[#6A4DFF] px-4 py-2 text-center font-semibold text-white"
          >
            Entrar como administrador
          </a>
          <a
            href="/auth/login?as=seller"
            className="rounded-lg border border-[#D6D0C8] px-4 py-2 text-center font-semibold"
          >
            Entrar como vendedor
          </a>
        </div>
      </section>
    </main>
  );
}
