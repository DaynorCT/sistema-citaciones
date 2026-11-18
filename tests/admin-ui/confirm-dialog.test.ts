import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ConfirmDialog } from "@/components/confirm-dialog";

const PANEL_ROOT = new URL("../../src/app/admin/(panel)/", import.meta.url).pathname;

function renderDialog(pending: boolean, confirmLabel = "Revocar"): string {
  return renderToStaticMarkup(
    createElement(ConfirmDialog, {
      request: {
        title: "Revocar dispositivo",
        description:
          "El dispositivo perderá el acceso a SIDN. Sus datos locales no se borran.",
        confirmLabel,
      },
      pending,
      onConfirm: () => {},
      onCancel: () => {},
    }),
  );
}

function collectPanelViews(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...collectPanelViews(path));
    else if (entry.name.endsWith(".tsx")) files.push(path);
  }
  return files;
}

describe("confirm dialog contract", () => {
  it("keeps the confirmation actionable until the mutation actually starts", () => {
    const html = renderDialog(false);

    expect(html).toContain("Revocar dispositivo");
    expect(html).toContain("Revocar");
    expect(html).not.toContain("Procesando");
    expect(html).not.toContain("disabled");
    expect(html).toContain('aria-busy="false"');
  });

  it("blocks the confirmation only while the mutation is in flight", () => {
    const html = renderDialog(true);

    expect(html).toContain("Procesando");
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("disabled");
  });

  it("never drives the dialog with the selected target instead of the action state", () => {
    const offenders: string[] = [];

    for (const file of collectPanelViews(PANEL_ROOT)) {
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(/pending=\{([^}]*)\}/g)) {
        if (match[1]!.includes("pendingId")) offenders.push(file);
      }
    }

    expect(offenders).toEqual([]);
  });
});
