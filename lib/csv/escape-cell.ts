/** RFC 4180-style CSV cell escape. */
export function escapeCsvCell(value: string): string {
  const needsQuotes = /[,"\r\n]/.test(value);
  if (!needsQuotes) return value;
  return `"${value.replaceAll('"', '""')}"`;
}

export function toCsvRows(headers: readonly string[], rows: readonly string[][]): string {
  const line = [headers.map(escapeCsvCell).join(",")];
  for (const row of rows) {
    line.push(row.map((c) => escapeCsvCell(c)).join(","));
  }
  return `${line.join("\r\n")}\r\n`;
}
