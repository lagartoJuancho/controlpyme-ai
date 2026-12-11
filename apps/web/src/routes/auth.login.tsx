import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { Logo } from "../components/Logo.js";

export const Route = createFileRoute("/auth/login")({
  component: LocalLoginPage,
});

function LocalLoginPage() {
  return (
    <main className="grid min-h-screen bg-paper lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="relative hidden overflow-hidden bg-ink p-12 text-ink-inverse lg:flex lg:flex-col">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 -left-24 size-[28rem] rounded-full bg-accent/40 blur-3xl"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -bottom-40 size-[24rem] rounded-full bg-accent/20 blur-3xl"
        />
        <div className="relative">
          <Logo tone="inverse" />
        </div>
        <div className="relative mt-auto max-w-md">
          <p className="text-micro text-ink-inverse/60 uppercase">Copiloto financiero</p>
          <p className="mt-3 text-[2.5rem] leading-[1.1] font-semibold tracking-[-0.03em]">
            La caja, las ventas y lo que falta cobrar, en un solo lugar.
          </p>
          <p className="mt-4 text-body text-ink-inverse/65">
            Para el dueño de la pyme que quiere saber cómo está su empresa hoy, sin esperar el
            cierre del mes.
          </p>
        </div>
      </section>
      <section className="flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-8 shadow-md">
          <div className="lg:hidden">
            <Logo />
          </div>
          <h1 className="mt-6 text-display font-semibold text-ink lg:mt-0">Ingreso local</h1>
          <p className="mt-2 text-body-sm text-ink-3">
            Este ingreso solo existe con APP_ENV=local y CPY_LOCAL_DEV_AUTH=true. La sesión, la
            cookie y el CSRF son los de producción.
          </p>
          <div className="mt-7 grid gap-2.5">
            <a
              href="/auth/login?as=admin"
              className="inline-flex h-11 items-center justify-between rounded-lg bg-accent px-4 font-semibold text-white shadow-sm transition-colors hover:bg-accent-hover"
            >
              Entrar como administrador
              <ArrowRight size={16} aria-hidden="true" />
            </a>
            <a
              href="/auth/login?as=seller"
              className="inline-flex h-11 items-center justify-between rounded-lg border border-line-strong bg-surface px-4 font-semibold text-ink shadow-xs transition-colors hover:bg-surface-hover"
            >
              Entrar como vendedor
              <ArrowRight size={16} aria-hidden="true" />
            </a>
          </div>
          <p className="mt-6 flex items-center gap-2 text-caption text-ink-3">
            <ShieldCheck size={14} aria-hidden="true" className="text-positive" />
            Solo para desarrollo local.
          </p>
        </div>
      </section>
    </main>
  );
}
