import { ManualUploadHistory } from "../../../components/upload/manual-upload-history";
import { ManualUploadForm } from "../../../components/upload/manual-upload-form";
import { getManualUploadHistory } from "../../../lib/upload/history";
import { acceptedEvidenceTypes } from "../../../lib/upload/types";

export default async function ManualUploadPage() {
  const uploadHistory = await getManualUploadHistory();

  return (
    <div>
      <p style={{ color: "#475569", marginTop: 0 }}>Manual intake</p>
      <h1 style={{ fontSize: "2rem", margin: "8px 0 16px" }}>Upload business evidence</h1>
      <p style={{ maxWidth: "720px" }}>
        Use this protected screen to prepare the first manual evidence intake flow. For this task,
        the browser only simulates the upload states; no file is sent, stored, processed, or
        persisted.
      </p>

      <section
        aria-labelledby="accepted-evidence-title"
        style={{
          display: "grid",
          gap: "12px",
          marginTop: "24px",
          maxWidth: "920px",
        }}
      >
        <h2 id="accepted-evidence-title" style={{ fontSize: "1.25rem", margin: 0 }}>
          Accepted MVP evidence types
        </h2>
        <div style={{ display: "grid", gap: "12px", gridTemplateColumns: "repeat(2, 1fr)" }}>
          {acceptedEvidenceTypes.map((evidenceType) => (
            <article
              key={evidenceType.id}
              style={{
                background: "#ffffff",
                border: "1px solid #e2e8f0",
                borderRadius: "12px",
                padding: "16px",
              }}
            >
              <h3 style={{ margin: 0 }}>{evidenceType.label}</h3>
              <p style={{ color: "#64748b", margin: "8px 0 0" }}>
                {evidenceType.description}
              </p>
            </article>
          ))}
        </div>
      </section>

      <ManualUploadForm />
      <ManualUploadHistory history={uploadHistory} />
    </div>
  );
}
