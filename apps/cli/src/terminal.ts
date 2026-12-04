import type { WriteStream } from "node:tty";
import { stripVTControlCharacters, styleText } from "node:util";

type Tone = "bold" | "dim" | "cyan" | "green" | "yellow" | "red";

export function ink(text: string, tone: Tone, stream: WriteStream = process.stdout) {
  return styleText(tone, text, { stream });
}

const statusStyles: Partial<Record<string, readonly [string, Tone]>> = {
  pending: ["· Pending", "dim"],
  running: ["● Running", "cyan"],
  completed: ["✓ Completed", "green"],
  "completed-with-errors": ["! Completed with errors", "yellow"],
  failed: ["✗ Failed", "red"],
  cancelled: ["⊘ Cancelled", "yellow"],
  skipped: ["– Skipped", "dim"],
  ready: ["✓ Ready", "green"],
  verified: ["✓ Verified", "green"],
  unverifiable: ["! Unverifiable", "yellow"],
  local: ["✓ Local", "green"],
  remote: ["↗ Hosted", "cyan"],
  missing: ["– Missing", "dim"],
  disabled: ["– Disabled", "dim"],
};

export function statusLabel(status: string) {
  const style = Object.hasOwn(statusStyles, status) ? statusStyles[status] : undefined;
  return style ? ink(style[0], style[1]) : status;
}

export const formatElapsed = (durationMs: number) =>
  durationMs < 1_000 ? `${Math.round(durationMs)} ms` : `${(durationMs / 1_000).toFixed(2)} s`;

export function printTable(headers: readonly string[], rows: readonly (readonly string[])[]) {
  // Ignore ANSI styling when aligning columns, and keep each record on one row.
  const columns = [headers, ...rows].map((row) =>
    row.map((cell) => cell.replace(/[\r\n\t]/g, " ")),
  );
  const width = (cell: string) => Array.from(stripVTControlCharacters(cell)).length;
  const widths = headers.map((_, column) =>
    columns.reduce((max, row) => Math.max(max, width(row[column] ?? "")), 0),
  );
  for (const [index, row] of columns.entries()) {
    const line = row
      .map((cell, column) => {
        if (column === row.length - 1) return cell;
        return cell + " ".repeat(widths[column] - width(cell));
      })
      .join("  ");
    console.log(index === 0 ? ink(line, "bold") : line);
  }
}
