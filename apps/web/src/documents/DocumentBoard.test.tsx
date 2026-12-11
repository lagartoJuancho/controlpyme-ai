// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { LoadResult } from "../catalog/types.js";
import { chooseOption } from "../testing/ui.js";
import { DocumentBoard } from "./DocumentBoard.js";
import type { DocumentRow, UploadInput } from "./types.js";

const DOCUMENT = "88888888-8888-4888-8888-888888888888";

const row: DocumentRow = {
  documentId: DOCUMENT,
  originalFilename: "factura.pdf",
  classification: "invoice",
  detectedMediaType: "application/pdf",
  byteSize: "12",
  linkStatus: "unlinked",
  actorUserId: "11111111-1111-4111-8111-111111111111",
  receivedAt: "2026-12-09",
  duplicateOfDocumentId: null,
  reviewItemId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  reviewStatus: "pending",
};

describe("DocumentBoard", () => {
  beforeEach(() => {
    cleanup();
  });

  it("keeps the upload key when the same file fails and is sent again", async () => {
    const seen: UploadInput[] = [];
    render(
      <DocumentBoard
        session={async () => ({ status: "ready", role: "SELLER", csrfToken: "csrf" })}
        loadDocuments={async () => ({ status: "ok", data: [row] })}
        upload={async (_csrf, input) => {
          seen.push(input);
          return "error";
        }}
      />,
    );
    expect(await screen.findByText("factura.pdf")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Descargar" })).toHaveAttribute(
      "href",
      `/documents/${DOCUMENT}/file`,
    );
    const file = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], "ticket.pdf", {
      type: "application/pdf",
    });
    const form = screen.getByRole("group", { name: "Cargar comprobante" });
    fireEvent.change(screen.getByLabelText("Archivo"), { target: { files: [file] } });
    fireEvent.submit(form);
    await waitFor(() => expect(seen).toHaveLength(1));
    fireEvent.submit(form);
    await waitFor(() => expect(seen).toHaveLength(2));
    expect(seen[0]?.idempotencyKey).toBe(seen[1]?.idempotencyKey);
    expect(seen[0]?.documentId).toBe(seen[1]?.documentId);
    expect(seen[0]).toMatchObject({ filename: "ticket.pdf", classification: "invoice" });
    expect(seen[0]?.subjectType).toBeUndefined();
    expect(screen.getByText("No pudimos guardar el comprobante.")).toBeInTheDocument();
  });

  it("shows the upload result and an empty list", async () => {
    const outcomes = ["invalid", "conflict", "too-large", "forbidden", "ok"];
    render(
      <DocumentBoard
        session={async () => ({ status: "ready", role: "ADMIN", csrfToken: "csrf" })}
        loadDocuments={async () => ({ status: "ok", data: [] })}
        upload={async () => outcomes.shift() ?? "error"}
      />,
    );
    expect(await screen.findByText("Todavía no hay comprobantes.")).toBeInTheDocument();
    const file = new File([new Uint8Array([1])], "factura.pdf", { type: "application/pdf" });
    const form = screen.getByRole("group", { name: "Cargar comprobante" });
    fireEvent.submit(form);
    expect(screen.getByText("Revisá los datos.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Archivo"), { target: { files: [file] } });
    chooseOption(screen.getByRole("combobox", { name: "Vincular a" }), "Venta");
    fireEvent.submit(form);
    expect(screen.getAllByText("Revisá los datos.").length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText("Identificador"), {
      target: { value: "88888888-8888-4888-8888-888888888888" },
    });
    for (const message of [
      "Revisá los datos.",
      "Esa carga ya se había enviado con otros datos.",
      "El archivo supera el tamaño permitido.",
      "No tenés permiso para cargar este comprobante.",
      "Comprobante guardado.",
    ]) {
      fireEvent.submit(form);
      expect(await screen.findByText(message)).toBeInTheDocument();
    }
  });

  it("asks for a session before showing the upload", async () => {
    render(
      <DocumentBoard
        session={async () => ({ status: "hidden" })}
        loadDocuments={async () => ({ status: "unauthorized" }) satisfies LoadResult<DocumentRow[]>}
      />,
    );
    expect(
      await screen.findByText("Iniciá sesión para cargar un comprobante."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Subir" })).not.toBeInTheDocument();
  });
});
