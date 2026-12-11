import { Mail, Trash2, UserCheck, UserPlus, Users, UserX } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  Badge,
  Button,
  CellStack,
  ConfirmDialog,
  Drawer,
  EmptyState,
  FormFooter,
  FormSection,
  IconButton,
  Notice,
  RowActions,
  SectionHeader,
  Select,
  Table,
  Td,
  TextInput,
  Th,
} from "../components/ui/index.js";

type MemberRole = "ADMIN" | "OPERATOR" | "SELLER" | "OWNER" | "ACCOUNTANT";
type InviteRole = "ADMIN" | "ACCOUNTANT" | "SELLER";

type Member = {
  userId: string;
  email: string;
  name: string;
  role: MemberRole;
  status: "INVITED" | "ACTIVE" | "SUSPENDED" | "DEACTIVATED";
};

type Invitation = {
  id: string;
  email: string;
  displayName: string | null;
  role: InviteRole;
};

const ROLE_LABEL: Record<MemberRole, string> = {
  ADMIN: "Administrador",
  ACCOUNTANT: "Contadora / Contador",
  SELLER: "Vendedor",
  OPERATOR: "Operador",
  OWNER: "Dueño",
};

const INVITE_ROLE_OPTIONS = [
  { value: "ADMIN", label: "Administrador", description: "Opera y configura toda la empresa." },
  {
    value: "ACCOUNTANT",
    label: "Contadora / Contador",
    description: "Consulta la empresa y la auditoría. No carga operaciones.",
  },
  {
    value: "SELLER",
    label: "Vendedor",
    description: "Carga sus ventas y cobros. Ve sus comisiones.",
  },
];

const STATUS = {
  ACTIVE: { label: "Activo", tone: "success" },
  INVITED: { label: "Invitado", tone: "info" },
  SUSPENDED: { label: "Suspendido", tone: "warning" },
  DEACTIVATED: { label: "Desactivado", tone: "neutral" },
} as const;

export function UsersPanel() {
  const [csrfToken, setCsrfToken] = useState("");
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<InviteRole>("SELLER");
  const [sellerPartyId, setSellerPartyId] = useState("");
  const [sellers, setSellers] = useState<
    { partyId: string; displayName: string; userId: string | null }[]
  >([]);
  const [message, setMessage] = useState("");
  const [confirming, setConfirming] = useState<
    { kind: "revoke"; invitation: Invitation } | { kind: "suspend"; member: Member } | null
  >(null);

  async function reload() {
    const response = await fetch("/access/users");
    if (!response.ok) {
      setMessage("No se pudo cargar el equipo.");
      return;
    }
    const body = (await response.json()) as { members: Member[]; invitations: Invitation[] };
    setMembers(body.members);
    setInvitations(body.invitations);
    setMessage("");
  }

  useEffect(() => {
    void reload();
    void fetch("/auth/me")
      .then((response) => response.json())
      .then((body: { csrfToken?: unknown }) => {
        if (typeof body.csrfToken === "string") {
          setCsrfToken(body.csrfToken);
        }
      });
  }, []);

  async function write(path: string, method: string, body?: unknown) {
    const response = await fetch(path, {
      method,
      headers: {
        "content-type": "application/json",
        "x-csrf-token": csrfToken,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      setMessage(payload?.error ?? "No se pudo guardar.");
      return;
    }
    setMessage("");
    await reload();
  }

  async function invite(event: FormEvent) {
    event.preventDefault();
    await write("/access/invitations", "POST", {
      email,
      role,
      ...(displayName.trim() === "" ? {} : { displayName: displayName.trim() }),
      ...(role === "SELLER" && sellerPartyId !== "" ? { sellerPartyId } : {}),
    });
    setOpen(false);
    setEmail("");
    setDisplayName("");
    setRole("SELLER");
    setSellerPartyId("");
  }

  useEffect(() => {
    if (!open || role !== "SELLER") {
      return;
    }
    let active = true;
    void fetch("/catalog/sellers", { credentials: "same-origin" })
      .then(async (response) => (response.ok ? ((await response.json()) as typeof sellers) : []))
      .then((rows) => {
        if (active) {
          setSellers(rows.filter((row) => row.userId === null));
        }
      })
      .catch(() => {
        if (active) {
          setSellers([]);
        }
      });
    return () => {
      active = false;
    };
  }, [open, role]);

  const setStatus = (member: Member, status: "ACTIVE" | "SUSPENDED") =>
    write(`/access/users/${member.userId}/status`, "PATCH", { status });

  return (
    <div className="grid gap-6">
      <SectionHeader
        title="Usuarios"
        description="Quién entra a la empresa y con qué rol."
        actions={
          <Button icon={UserPlus} onClick={() => setOpen(true)}>
            Invitar usuario
          </Button>
        }
      />
      {message === "" ? null : (
        <div role="alert">
          <Notice tone="danger">{message}</Notice>
        </div>
      )}
      <section aria-label="Miembros" className="grid gap-3">
        <h3 className="text-micro text-ink-3 uppercase">Miembros</h3>
        {members.length === 0 ? (
          <EmptyState icon={Users} title="Todavía no hay miembros." />
        ) : (
          <Table label="Miembros">
            <thead>
              <tr>
                <Th>Persona</Th>
                <Th>Rol</Th>
                <Th>Estado</Th>
                <Th className="w-24 !text-right">Acciones</Th>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => (
                <tr key={member.userId}>
                  <Td>
                    <CellStack primary={member.name || member.email} secondary={member.email} />
                  </Td>
                  <Td>
                    <Select
                      aria-label={`Rol de ${member.email}`}
                      size="sm"
                      className="w-52"
                      value={member.role}
                      options={[
                        ...(member.role === "OPERATOR" || member.role === "OWNER"
                          ? [{ value: member.role, label: ROLE_LABEL[member.role] }]
                          : []),
                        ...INVITE_ROLE_OPTIONS,
                      ]}
                      onChange={(next) =>
                        void write(`/access/users/${member.userId}/role`, "PATCH", { role: next })
                      }
                    />
                  </Td>
                  <Td>
                    <Badge tone={STATUS[member.status].tone}>{STATUS[member.status].label}</Badge>
                  </Td>
                  <Td>
                    {member.status === "ACTIVE" || member.status === "SUSPENDED" ? (
                      <RowActions>
                        {member.status === "ACTIVE" ? (
                          <IconButton
                            label="Desactivar"
                            icon={UserX}
                            tone="danger"
                            onClick={() => setConfirming({ kind: "suspend", member })}
                          />
                        ) : (
                          <IconButton
                            label="Activar"
                            icon={UserCheck}
                            tone="primary"
                            onClick={() => void setStatus(member, "ACTIVE")}
                          />
                        )}
                      </RowActions>
                    ) : null}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </section>
      <section aria-label="Invitaciones pendientes" className="grid gap-3">
        <h3 className="text-micro text-ink-3 uppercase">Invitaciones pendientes</h3>
        {invitations.length === 0 ? (
          <EmptyState
            icon={Mail}
            title="No hay invitaciones pendientes."
            detail="Las invitaciones enviadas aparecen acá hasta que la persona entra."
          />
        ) : (
          <Table label="Invitaciones pendientes">
            <thead>
              <tr>
                <Th>Email</Th>
                <Th>Rol</Th>
                <Th className="w-24 !text-right">Acciones</Th>
              </tr>
            </thead>
            <tbody>
              {invitations.map((invitation) => (
                <tr key={invitation.id}>
                  <Td>
                    <CellStack
                      primary={invitation.email}
                      {...(invitation.displayName === null
                        ? {}
                        : { secondary: invitation.displayName })}
                    />
                  </Td>
                  <Td className="text-ink-2">{ROLE_LABEL[invitation.role]}</Td>
                  <Td>
                    <RowActions>
                      <IconButton
                        label="Revocar"
                        icon={Trash2}
                        tone="danger"
                        onClick={() => setConfirming({ kind: "revoke", invitation })}
                      />
                    </RowActions>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </section>
      <ConfirmDialog
        open={confirming !== null}
        title={
          confirming?.kind === "revoke" ? "¿Revocar la invitación?" : "¿Desactivar este usuario?"
        }
        description={
          confirming?.kind === "revoke"
            ? `${confirming.invitation.email} ya no va a poder entrar con este enlace.`
            : confirming?.kind === "suspend"
              ? `${confirming.member.email} deja de poder entrar. Lo podés volver a activar después.`
              : undefined
        }
        confirmLabel={confirming?.kind === "revoke" ? "Revocar invitación" : "Desactivar usuario"}
        onCancel={() => setConfirming(null)}
        onConfirm={() => {
          const current = confirming;
          setConfirming(null);
          if (current?.kind === "revoke") {
            void write(`/access/invitations/${current.invitation.id}/revoke`, "POST");
          } else if (current?.kind === "suspend") {
            void setStatus(current.member, "SUSPENDED");
          }
        }}
      />
      <Drawer
        open={open}
        title="Invitar usuario"
        description="Le llega un email para entrar con el rol que elijas."
        onClose={() => setOpen(false)}
      >
        <form className="form" onSubmit={(event) => void invite(event)}>
          <fieldset>
            <legend>Invitar usuario</legend>
            <FormSection title="Persona">
              <TextInput
                label="Email"
                type="email"
                required
                value={email}
                placeholder="nombre@empresa.com"
                onChange={(event) => setEmail(event.target.value)}
              />
              <TextInput
                label="Nombre"
                value={displayName}
                placeholder="Opcional"
                onChange={(event) => setDisplayName(event.target.value)}
              />
            </FormSection>
            <FormSection title="Acceso">
              <Select
                label="Rol"
                value={role}
                options={INVITE_ROLE_OPTIONS}
                onChange={(next) => setRole(next as InviteRole)}
              />
              {role === "SELLER" ? (
                <Select
                  label="Vendedor existente"
                  value={sellerPartyId}
                  hint="Si ya cargaste al vendedor, vinculalo para que vea sus ventas."
                  options={[
                    { value: "", label: "Crear uno nuevo" },
                    ...sellers.map((seller) => ({
                      value: seller.partyId,
                      label: seller.displayName,
                    })),
                  ]}
                  onChange={setSellerPartyId}
                />
              ) : null}
            </FormSection>
            <FormFooter>
              <Button type="submit" icon={Mail}>
                Enviar invitación
              </Button>
            </FormFooter>
          </fieldset>
        </form>
      </Drawer>
    </div>
  );
}
