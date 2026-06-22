export type EvidenceType = {
  id: "invoice" | "ticket" | "bank_statement" | "receipt";
  label: string;
  description: string;
};

export type UploadState = "idle" | "loading" | "success" | "error";

export type SelectedFile = {
  name: string;
  sizeInBytes: number;
  type: string;
};

export const acceptedEvidenceTypes: EvidenceType[] = [
  {
    id: "invoice",
    label: "Facturas",
    description: "Factura A, B or C received as PDF, image, or screenshot.",
  },
  {
    id: "ticket",
    label: "Tickets",
    description: "Purchase or expense tickets used as business evidence.",
  },
  {
    id: "bank_statement",
    label: "Extractos bancarios",
    description: "Bank or account statements that support movements or reconciliation.",
  },
  {
    id: "receipt",
    label: "Comprobantes",
    description: "Transfer receipts, payment receipts, and collection evidence.",
  },
];
