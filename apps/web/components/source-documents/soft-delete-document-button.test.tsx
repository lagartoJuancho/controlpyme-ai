import assert from "node:assert/strict";
import test from "node:test";

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  SOFT_DELETE_CONFIRMATION_MESSAGE,
  SoftDeleteDocumentButtonView,
} from "./soft-delete-document-button";

test("renders soft delete action and warning copy", () => {
  const html = renderToStaticMarkup(
    <SoftDeleteDocumentButtonView isDeleting={false} message={null} onSoftDelete={() => {}} />,
  );

  assert.match(html, /Eliminar referencia/);
  assert.match(html, /Original stored evidence is not deleted/);
  assert.match(SOFT_DELETE_CONFIRMATION_MESSAGE, /no eliminará la evidencia original almacenada/);
});
