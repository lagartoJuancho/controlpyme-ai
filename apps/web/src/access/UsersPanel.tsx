import { Trash2, UserCheck, UserX } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  Badge,
  Button,
  Drawer,
  IconButton,
  Input,
  RowActions,
  Select,
  Table,
  Td,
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

  return (
    <div className="grid gap-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Usuarios</h2>
        <Button onClick={() => setOpen(true)}>+ Invitar usuario</Button>
      </div>
      {message === "" ? null : <p role="alert">{message}</p>}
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
                <div className="font-medium">{member.name || member.email}</div>
                <div className="text-[#6B6578]">{member.email}</div>
              </Td>
              <Td>
                <Select
                  aria-label={`Rol de ${member.email}`}
                  value={member.role}
                  onChange={(event) =>
                    void write(`/access/users/${member.userId}/role`, "PATCH", {
                      role: event.target.value,
                    })
                  }
                >
                  {member.role === "OPERATOR" || member.role === "OWNER" ? (
                    <option value={member.role}>{ROLE_LABEL[member.role]}</option>
                  ) : null}
                  <option value="ADMIN">Administrador</option>
                  <option value="ACCOUNTANT">Contadora / Contador</option>
                  <option value="SELLER">Vendedor</option>
                </Select>
              </Td>
              <Td>
                <Badge tone={member.status === "ACTIVE" ? "success" : "neutral"}>
                  {member.status === "ACTIVE" ? "Activo" : "Inactivo"}
                </Badge>
              </Td>
              <Td>
                {member.status === "ACTIVE" || member.status === "SUSPENDED" ? (
                  <RowActions>
                    <IconButton
                      label={member.status === "ACTIVE" ? "Desactivar" : "Activar"}
                      icon={member.status === "ACTIVE" ? UserX : UserCheck}
                      tone={member.status === "ACTIVE" ? "danger" : "primary"}
                      onClick={() =>
                        void write(`/access/users/${member.userId}/status`, "PATCH", {
                          status: member.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE",
                        })
                      }
                    />
                  </RowActions>
                ) : null}
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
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
              <Td>{invitation.email}</Td>
              <Td>{ROLE_LABEL[invitation.role]}</Td>
              <Td>
                <RowActions>
                  <IconButton
                    label="Revocar"
                    icon={Trash2}
                    tone="danger"
                    onClick={() =>
                      void write(`/access/invitations/${invitation.id}/revoke`, "POST")
                    }
                  />
                </RowActions>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
      <Drawer open={open} title="Invitar usuario" onClose={() => setOpen(false)}>
        <form className="grid gap-3" onSubmit={(event) => void invite(event)}>
          <label className="grid gap-1 text-sm">
            Email
            <Input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label className="grid gap-1 text-sm">
            Nombre
            <Input value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
          </label>
          <label className="grid gap-1 text-sm">
            Rol
            <Select
              aria-label="Rol de la invitación"
              value={role}
              onChange={(event) => setRole(event.target.value as InviteRole)}
            >
              <option value="ADMIN">Administrador</option>
              <option value="ACCOUNTANT">Contadora / Contador</option>
              <option value="SELLER">Vendedor</option>
            </Select>
          </label>
          {role === "SELLER" ? (
            <label className="grid gap-1 text-sm">
              Vendedor existente
              <Select
                aria-label="Vendedor existente"
                value={sellerPartyId}
                onChange={(event) => setSellerPartyId(event.target.value)}
              >
                <option value="">Crear uno nuevo</option>
                {sellers.map((seller) => (
                  <option key={seller.partyId} value={seller.partyId}>
                    {seller.displayName}
                  </option>
                ))}
              </Select>
            </label>
          ) : null}
          <Button type="submit">Enviar invitación</Button>
        </form>
      </Drawer>
    </div>
  );
}
