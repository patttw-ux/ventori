"use client";

import Papa, { type ParseResult } from "papaparse";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";

import { clearMorningBriefingLocalStorageForStore } from "@/components/dashboard/dashboard-morning-briefing";
import { Button } from "@/components/ui/button";
import { extractPdfText } from "@/lib/pdf-text";
import {
  ANALYZING_MESSAGES,
  MESSAGE_INTERVAL_MS,
} from "@/lib/constants/analyzing-messages";
import {
  type CategoryBlock,
  classifyItemFromBlocks,
  DEFAULT_PRODUCT_CATEGORY,
  type ProductCategory,
  scanCategoryBlocks,
} from "@/lib/products/category";
import {
  isApprovePoSuccessBody,
  isPoResponse,
  PENDING_PO_STORAGE_KEY,
  type PoResponse,
  type SalesPayload,
} from "@/lib/types/po";
import { cn } from "@/lib/utils";

type UploadState = "idle" | "parsing" | "ready" | "error";
type ViewStep = "upload" | "review";
type ConfirmState = "idle" | "loading";

type CsvRow = Record<string, string>;

interface ParsedCsv {
  headers: string[];
  rows: CsvRow[];
  previewRows: CsvRow[];
  rowCount: number;
}

type SalesParsed =
  | { format: "tabular"; csv: ParsedCsv }
  | {
      format: "pdf";
      previewText: string;
      fullText: string;
      fullTextLength: number;
      pageCount: number;
    };

interface SalesUploadSlotState {
  status: UploadState;
  fileName: string | null;
  parsed: SalesParsed | null;
  /** QuickBooks-style category section blocks scanned from the source file. */
  categoryBlocks: CategoryBlock[];
  error: string | null;
}

interface InventoryUploadSlotState {
  status: UploadState;
  fileName: string | null;
  parsed: ParsedCsv | null;
  error: string | null;
}

const EMPTY_SALES_STATE: SalesUploadSlotState = {
  status: "idle",
  fileName: null,
  parsed: null,
  categoryBlocks: [],
  error: null,
};

const EMPTY_INVENTORY_STATE: InventoryUploadSlotState = {
  status: "idle",
  fileName: null,
  parsed: null,
  error: null,
};

const SALES_ACCEPTED_FILE_INPUT =
  ".pdf,.csv,.xlsx,.xls,application/pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel";

const INVENTORY_ACCEPTED_FILE_INPUT =
  ".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel";

const PDF_PREVIEW_CHAR_LIMIT = 12_000;

function isAcceptedSalesFile(file: File): boolean {
  const type = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf")) {
    return true;
  }
  if (name.endsWith(".csv")) {
    return true;
  }
  if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
    return true;
  }
  if (type === "application/pdf") {
    return true;
  }
  if (type.includes("csv")) {
    return true;
  }
  if (
    type === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    type === "application/vnd.ms-excel"
  ) {
    return true;
  }
  return false;
}

function isAcceptedInventoryFile(file: File): boolean {
  const type = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  if (name.endsWith(".csv")) {
    return true;
  }
  if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
    return true;
  }
  if (type.includes("csv")) {
    return true;
  }
  if (
    type === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    type === "application/vnd.ms-excel"
  ) {
    return true;
  }
  return false;
}

function isPdfFile(file: File): boolean {
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf")) {
    return true;
  }
  return file.type.toLowerCase() === "application/pdf";
}

function shouldParseAsExcel(file: File): boolean {
  const name = file.name.toLowerCase();
  if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
    return true;
  }
  const type = file.type.toLowerCase();
  return (
    type === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    type === "application/vnd.ms-excel"
  );
}

function normalizeCsvRows(rows: Record<string, unknown>[]): CsvRow[] {
  return rows.reduce<CsvRow[]>((acc, row) => {
    const normalizedRow: CsvRow = {};

    for (const [key, value] of Object.entries(row)) {
      if (key === "__parsed_extra") {
        continue;
      }

      const normalizedKey = key.trim();
      if (normalizedKey.length === 0) {
        continue;
      }
      normalizedRow[normalizedKey] = String(value ?? "").trim();
    }

    const hasData = Object.values(normalizedRow).some((cell) => cell.length > 0);
    if (hasData) {
      acc.push(normalizedRow);
    }

    return acc;
  }, []);
}

function finalizeNormalizedRows(rows: CsvRow[]): ParsedCsv {
  if (rows.length === 0) {
    throw new Error("No data rows found in this file.");
  }

  const firstRow = rows[0];
  if (!firstRow) {
    throw new Error("No headers found in this file.");
  }

  const headers = Object.keys(firstRow);
  if (headers.length === 0) {
    throw new Error("No headers found in this file.");
  }

  return {
    headers,
    rows,
    previewRows: rows.slice(0, 5),
    rowCount: rows.length,
  };
}

function parseCsvFile(file: File): Promise<ParsedCsv> {
  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, unknown>>(file, {
      header: true,
      skipEmptyLines: "greedy",
      complete: (result: ParseResult<Record<string, unknown>>) => {
        try {
          const parseErrors = result.errors.filter((error) => error.code !== "UndetectableDelimiter");
          if (parseErrors.length > 0) {
            reject(new Error(parseErrors[0]?.message ?? "Unable to parse this file."));
            return;
          }

          const rows = normalizeCsvRows(result.data);
          resolve(finalizeNormalizedRows(rows));
        } catch (error: unknown) {
          reject(error instanceof Error ? error : new Error("Unable to parse this file."));
        }
      },
      error: (error: Error) => {
        reject(error);
      },
    });
  });
}

async function parseExcelFile(file: File): Promise<ParsedCsv> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error("No sheets found in this Excel file.");
  }
  const sheet = workbook.Sheets[firstSheetName];
  if (!sheet) {
    throw new Error("Unable to read the first sheet.");
  }

  const data = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
    raw: false,
    blankrows: false,
  });
  const rows = normalizeCsvRows(data);
  return finalizeNormalizedRows(rows);
}

function parseUploadedSpreadsheet(file: File): Promise<ParsedCsv> {
  if (shouldParseAsExcel(file)) {
    return parseExcelFile(file);
  }
  return parseCsvFile(file);
}

/**
 * Flattens tabular CSV/Excel rows into a single newline-separated text blob so
 * the shared QuickBooks category scanner can locate section headers like
 * "Inventory" / "Parts" that often appear as their own row in QuickBooks
 * tabular exports.
 */
function tabularRowsToScanText(parsed: ParsedCsv): string {
  const lines: string[] = [];
  for (const row of parsed.rows) {
    const cells = parsed.headers
      .map((h) => row[h] ?? "")
      .filter((cell) => cell.length > 0);
    lines.push(cells.join(" "));
  }
  return lines.join("\n");
}

function TabularPreview({
  idPrefix,
  parsed,
}: {
  idPrefix: string;
  parsed: ParsedCsv;
}) {
  return (
    <div className="rounded-[12px] border border-[#E8E6E0] bg-[#FAFAF8] p-4 dark:border-[#333331] dark:bg-[#1C1C1A]">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-medium text-[#2C2C2A] dark:text-[#F1EFE8]">Detected headers:</p>
        {parsed.headers.map((header) => (
          <span
            key={`${idPrefix}-${header}`}
            className="rounded-lg border border-[#E8E6E0] bg-[#F1EFE8] px-2 py-1 text-xs font-normal text-[#2C2C2A] dark:border-[#333331] dark:bg-[#2A2A28] dark:text-[#F1EFE8]"
          >
            {header}
          </span>
        ))}
      </div>

      <p className="mt-3 text-sm font-normal text-[#888780]">
        Row count:{" "}
        <span className="font-medium text-[#2C2C2A] dark:text-[#F1EFE8]">{parsed.rowCount}</span>
      </p>

      <div className="mt-3 overflow-x-auto rounded-[8px] border border-[#E8E6E0] bg-white dark:border-[#333331] dark:bg-[#262624]">
        <table className="w-full min-w-[480px] border-collapse text-left text-sm">
          <thead className="bg-[#F1EFE8] dark:bg-[#2A2A28]">
            <tr>
              {parsed.headers.map((header) => (
                <th
                  key={`${idPrefix}-head-${header}`}
                  className="border-b border-[#E8E6E0] px-3 py-2 font-medium text-[#2C2C2A] dark:border-[#333331] dark:text-[#F1EFE8]"
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {parsed.previewRows.map((row, rowIndex) => (
              <tr key={`${idPrefix}-row-${rowIndex}`}>
                {parsed.headers.map((header) => (
                  <td
                    key={`${idPrefix}-cell-${rowIndex}-${header}`}
                    className="border-b border-[#F1EFE8] px-3 py-2 font-normal text-[#2C2C2A] dark:border-[#333331] dark:text-[#F1EFE8]"
                  >
                    {row[header] ?? ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs font-normal text-[#888780]">Previewing first 5 rows.</p>
    </div>
  );
}

function SalesPreview({ parsed }: { parsed: SalesParsed }) {
  if (parsed.format === "pdf") {
    const truncated = parsed.fullTextLength > parsed.previewText.length;
    return (
      <div className="rounded-[12px] border border-[#E8E6E0] bg-[#FAFAF8] p-4 dark:border-[#333331] dark:bg-[#1C1C1A]">
        <p className="text-sm font-normal text-[#888780] dark:text-[#9E9B92]">
          {parsed.pageCount} page{parsed.pageCount === 1 ? "" : "s"} · {parsed.fullTextLength.toLocaleString()}{" "}
          characters extracted
        </p>
        <div className="mt-3 max-h-[min(420px,50vh)] overflow-y-auto rounded-[8px] border border-[#E8E6E0] bg-white p-4 dark:border-[#333331] dark:bg-[#262624]">
          <pre className="whitespace-pre-wrap font-mono text-xs font-normal leading-relaxed text-[#2C2C2A] dark:text-[#F1EFE8]">
            {parsed.previewText.length > 0 ? parsed.previewText : "(No visible text in this PDF.)"}
          </pre>
        </div>
        {truncated ? (
          <p className="mt-2 text-xs font-normal text-[#888780]">
            Preview shows the start of the document. The full text will be used when you import.
          </p>
        ) : null}
      </div>
    );
  }
  return <TabularPreview idPrefix="sales" parsed={parsed.csv} />;
}

function SalesUploadZone({
  state,
  onFileSelected,
}: {
  state: SalesUploadSlotState;
  onFileSelected: (file: File) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);

  const handleFile = (file: File | null) => {
    if (!file) {
      return;
    }
    onFileSelected(file);
  };

  return (
    <section className="space-y-4">
      <div
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onClick={() => fileInputRef.current?.click()}
        onDragEnter={(event) => {
          event.preventDefault();
          setIsDragActive(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragActive(true);
        }}
        onDragLeave={(event) => {
          event.preventDefault();
          setIsDragActive(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragActive(false);
          const file = event.dataTransfer.files.item(0);
          handleFile(file);
        }}
        className={cn(
          "flex min-h-[220px] cursor-pointer flex-col justify-center rounded-[12px] border border-dashed border-[#E8E6E0] bg-[#F1EFE8] p-10 outline-none transition-colors hover:border-[#D5D2C9] dark:border-[#333331] dark:bg-[#2A2A28] dark:hover:border-[#444441]",
          isDragActive && "border-[#2D5A3D] bg-[#E8E4DA] dark:bg-[#333331]",
          state.status === "error" && "border-[#B7504A]",
        )}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept={SALES_ACCEPTED_FILE_INPUT}
          className="hidden"
          onChange={(event) => {
            const file = event.currentTarget.files?.item(0) ?? null;
            handleFile(file);
            event.currentTarget.value = "";
          }}
        />

        <div className="space-y-3 text-center">
          <h3 className="text-base font-medium text-[#2C2C2A] dark:text-[#F1EFE8]">
            Upload your QuickBooks sales report — PDF, Excel, or CSV
          </h3>
          <p className="text-sm font-normal text-[#888780] dark:text-[#9E9B92]">
            Pick the export that matches what you already use today. We show a preview first — nothing is saved to the
            cloud yet.
          </p>
          <p className="text-sm font-normal text-[#2C2C2A] dark:text-[#F1EFE8]">
            Drag and drop a file here, or click to browse (.pdf, .csv, .xlsx, .xls).
          </p>
        </div>

        <div className="mt-6 text-center text-sm font-normal">
          {state.status === "idle" && (
            <p className="text-[#888780] dark:text-[#9E9B92]">Waiting for your sales report.</p>
          )}
          {state.status === "parsing" && (
            <p className="text-[#2C2C2A] dark:text-[#F1EFE8]">Reading your file...</p>
          )}
          {state.status === "ready" && (
            <p className="text-[#2D5A3D]">
              Ready: <span className="font-medium">{state.fileName}</span>
            </p>
          )}
          {state.status === "error" && (
            <p className="text-[#B7504A]">
              {state.error ?? "This file could not be read. Try another file."}
            </p>
          )}
        </div>
      </div>

      {state.parsed ? <SalesPreview parsed={state.parsed} /> : null}
    </section>
  );
}

function InventoryUploadZone({
  state,
  onFileSelected,
}: {
  state: InventoryUploadSlotState;
  onFileSelected: (file: File) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);

  const handleFile = (file: File | null) => {
    if (!file) {
      return;
    }
    onFileSelected(file);
  };

  return (
    <section className="space-y-4 pt-2">
      <div
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onClick={() => fileInputRef.current?.click()}
        onDragEnter={(event) => {
          event.preventDefault();
          setIsDragActive(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragActive(true);
        }}
        onDragLeave={(event) => {
          event.preventDefault();
          setIsDragActive(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragActive(false);
          const file = event.dataTransfer.files.item(0);
          handleFile(file);
        }}
        className={cn(
          "rounded-[12px] border border-dashed border-[#E8E6E0] bg-[#FAFAF8] p-6 outline-none transition-colors hover:border-[#D5D2C9] dark:border-[#333331] dark:bg-[#1C1C1A] dark:hover:border-[#444441]",
          isDragActive && "border-[#2D5A3D] bg-[#E8E4DA] dark:bg-[#2A2A28]",
          state.status === "error" && "border-[#B7504A]",
        )}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept={INVENTORY_ACCEPTED_FILE_INPUT}
          className="hidden"
          onChange={(event) => {
            const file = event.currentTarget.files?.item(0) ?? null;
            handleFile(file);
            event.currentTarget.value = "";
          }}
        />

        <div className="space-y-2 text-left">
          <h4 className="text-base font-medium text-[#2C2C2A] dark:text-[#F1EFE8]">Inventory count file</h4>
          <p className="text-sm font-normal text-[#888780] dark:text-[#9E9B92]">
            CSV or Excel with your latest shelf or stockroom quantities — same idea as a spreadsheet export.
          </p>
          <p className="text-sm font-normal text-[#2C2C2A] dark:text-[#F1EFE8]">
            Drag and drop a CSV or Excel file, or click to choose one.
          </p>
        </div>

        <div className="mt-4 text-sm font-normal">
          {state.status === "idle" && (
            <p className="text-[#888780] dark:text-[#9E9B92]">No inventory file yet.</p>
          )}
          {state.status === "parsing" && (
            <p className="text-[#2C2C2A] dark:text-[#F1EFE8]">Parsing your file...</p>
          )}
          {state.status === "ready" && (
            <p className="text-[#2D5A3D]">
              Ready: <span className="font-medium">{state.fileName}</span>
            </p>
          )}
          {state.status === "error" && (
            <p className="text-[#B7504A]">
              {state.error ?? "This file could not be read. Try another file."}
            </p>
          )}
        </div>
      </div>

      {state.parsed ? <TabularPreview idPrefix="inventory" parsed={state.parsed} /> : null}
    </section>
  );
}

function buildSalesPayload(parsed: SalesParsed): SalesPayload {
  if (parsed.format === "tabular") {
    return {
      format: "tabular",
      headers: parsed.csv.headers,
      rows: parsed.csv.rows,
    };
  }
  return { format: "pdf", text: parsed.fullText };
}

/** User formula: 8s base + 0.05s per row (tabular rows or PDF non-empty lines). */
const BASE_DURATION_MS = 8000;
const PER_ROW_MS = 50;

function extractItemNames(parsed: SalesParsed | null): string[] {
  if (!parsed || parsed.format !== "tabular") {
    return [];
  }
  const { csv } = parsed;
  const itemHeader =
    csv.headers.find((h) => /^(sku|item|product|name|description)/i.test(h.trim())) ?? csv.headers[0];
  if (!itemHeader) {
    return [];
  }
  const seen = new Set<string>();
  const list: string[] = [];
  for (const row of csv.rows) {
    const v = (row[itemHeader] ?? "").trim();
    if (v.length === 0 || seen.has(v)) {
      continue;
    }
    seen.add(v);
    list.push(v);
  }
  return list;
}

function estimateDurationMs(parsed: SalesParsed | null): number {
  if (!parsed) {
    return BASE_DURATION_MS;
  }
  if (parsed.format === "tabular") {
    return BASE_DURATION_MS + PER_ROW_MS * parsed.csv.rowCount;
  }
  const lineCount = parsed.fullText.split(/\r?\n/).filter((l) => l.trim().length > 0).length;
  return BASE_DURATION_MS + PER_ROW_MS * lineCount;
}

const ELAPSED_TICK_MS = 100;
const MIN_ITEM_CYCLE_MS = 150;

function AnalyzingState({
  active,
  items,
  estimatedDurationMs,
}: {
  active: boolean;
  items: readonly string[];
  estimatedDurationMs: number;
}) {
  const [messageIndex, setMessageIndex] = useState(0);
  const [itemIndex, setItemIndex] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const messageTimerRef = useRef<number | null>(null);
  const itemTimerRef = useRef<number | null>(null);
  const elapsedTimerRef = useRef<number | null>(null);

  const durationDenominatorMs = Math.max(1, estimatedDurationMs);

  useEffect(() => {
    if (!active) {
      queueMicrotask(() => {
        setMessageIndex(0);
        setItemIndex(0);
        setElapsedMs(0);
      });
      return;
    }

    messageTimerRef.current = window.setInterval(() => {
      setMessageIndex((i) => (i + 1) % ANALYZING_MESSAGES.length);
    }, MESSAGE_INTERVAL_MS);

    elapsedTimerRef.current = window.setInterval(() => {
      setElapsedMs((m) => m + ELAPSED_TICK_MS);
    }, ELAPSED_TICK_MS);

    if (items.length > 0) {
      const itemCycleMs = Math.max(MIN_ITEM_CYCLE_MS, Math.round(estimatedDurationMs / items.length));
      itemTimerRef.current = window.setInterval(() => {
        setItemIndex((i) => (i + 1) % items.length);
      }, itemCycleMs);
    }

    return () => {
      if (messageTimerRef.current !== null) {
        window.clearInterval(messageTimerRef.current);
        messageTimerRef.current = null;
      }
      if (itemTimerRef.current !== null) {
        window.clearInterval(itemTimerRef.current);
        itemTimerRef.current = null;
      }
      if (elapsedTimerRef.current !== null) {
        window.clearInterval(elapsedTimerRef.current);
        elapsedTimerRef.current = null;
      }
    };
  }, [active, items, estimatedDurationMs]);

  if (!active) {
    return null;
  }

  const progressPct = Math.min(95, Math.round((elapsedMs / durationDenominatorMs) * 100));
  const overrun = elapsedMs >= estimatedDurationMs;
  const remainingSeconds = Math.max(0, Math.ceil((estimatedDurationMs - elapsedMs) / 1000));
  const elapsedSeconds = Math.floor(elapsedMs / 1000);

  return (
    <div role="status" aria-live="polite" className="flex w-full flex-col items-center gap-3 py-2">
      <div
        aria-hidden
        className="h-8 w-8 animate-spin rounded-full border-4 border-[#2D5A3D]/20 border-t-[#2D5A3D]"
      />
      <p className="text-center text-sm font-normal text-[#888780]">{ANALYZING_MESSAGES[messageIndex]}</p>
      {items.length > 0 ? (
        <p className="max-w-full truncate text-xs font-normal text-[#888780]/80">
          Reviewing:{" "}
          <span className="font-medium text-[#2C2C2A] dark:text-[#F1EFE8]">{items[itemIndex]}</span>
        </p>
      ) : null}
      <div className="w-full max-w-sm space-y-1.5">
        <div className="h-1 w-full overflow-hidden rounded-full bg-[#E8E6E0] dark:bg-[#333331]">
          <div
            className="h-full rounded-full bg-[#2D5A3D] transition-[width] duration-200 ease-linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-xs font-normal text-[#888780]">
          <span>{progressPct}%</span>
          <span>
            {overrun ? "Taking a bit longer than usual..." : `Est. finish in ${remainingSeconds}s`}
          </span>
        </div>
      </div>
      <p className="self-end text-xs font-normal text-[#888780]/60">{elapsedSeconds}s</p>
    </div>
  );
}

export type CatalogUploadProps = {
  storeId: string;
  /** Hide standalone “Catalog intake” intro when embedded in Inventory page Section C. */
  embedded?: boolean;
  /** When set, called instead of navigating to `/orders` after a successful import. */
  onImportSuccess?: () => void;
};

export function CatalogUpload({ storeId, embedded = false, onImportSuccess }: CatalogUploadProps) {
  const router = useRouter();
  const [salesUpload, setSalesUpload] = useState<SalesUploadSlotState>(EMPTY_SALES_STATE);
  const [inventoryUpload, setInventoryUpload] = useState<InventoryUploadSlotState>(EMPTY_INVENTORY_STATE);
  const [viewStep, setViewStep] = useState<ViewStep>("upload");
  const [confirmState, setConfirmState] = useState<ConfirmState>("idle");
  const [confirmError, setConfirmError] = useState<string | null>(null);

  const itemNames = useMemo(() => extractItemNames(salesUpload.parsed), [salesUpload.parsed]);
  const estimatedDurationMs = useMemo(() => estimateDurationMs(salesUpload.parsed), [salesUpload.parsed]);

  const handleSalesFileSelected = async (file: File) => {
    if (!isAcceptedSalesFile(file)) {
      setSalesUpload({
        status: "error",
        fileName: file.name,
        parsed: null,
        categoryBlocks: [],
        error: "Please upload a PDF (.pdf), CSV (.csv), or Excel (.xlsx, .xls) file.",
      });
      return;
    }

    setSalesUpload({
      status: "parsing",
      fileName: file.name,
      parsed: null,
      categoryBlocks: [],
      error: null,
    });

    try {
      if (isPdfFile(file)) {
        const { text, pageCount } = await extractPdfText(file);
        if (text.length === 0) {
          throw new Error("Could not read text from this PDF. Try exporting as Excel or CSV instead.");
        }
        const previewText = text.slice(0, PDF_PREVIEW_CHAR_LIMIT);
        setSalesUpload({
          status: "ready",
          fileName: file.name,
          parsed: {
            format: "pdf",
            previewText,
            fullText: text,
            fullTextLength: text.length,
            pageCount,
          },
          categoryBlocks: scanCategoryBlocks(text),
          error: null,
        });
        return;
      }

      const csv = await parseUploadedSpreadsheet(file);
      setSalesUpload({
        status: "ready",
        fileName: file.name,
        parsed: { format: "tabular", csv },
        categoryBlocks: scanCategoryBlocks(tabularRowsToScanText(csv)),
        error: null,
      });
    } catch (error: unknown) {
      setSalesUpload({
        status: "error",
        fileName: file.name,
        parsed: null,
        categoryBlocks: [],
        error: error instanceof Error ? error.message : "Unable to parse this file.",
      });
    }
  };

  const handleInventoryFileSelected = async (file: File) => {
    if (!isAcceptedInventoryFile(file)) {
      setInventoryUpload({
        status: "error",
        fileName: file.name,
        parsed: null,
        error: "Please upload a CSV (.csv) or Excel (.xlsx, .xls) file.",
      });
      return;
    }

    setInventoryUpload({
      status: "parsing",
      fileName: file.name,
      parsed: null,
      error: null,
    });

    try {
      const parsed = await parseUploadedSpreadsheet(file);
      setInventoryUpload({
        status: "ready",
        fileName: file.name,
        parsed,
        error: null,
      });
    } catch (error: unknown) {
      setInventoryUpload({
        status: "error",
        fileName: file.name,
        parsed: null,
        error: error instanceof Error ? error.message : "Unable to parse this file.",
      });
    }
  };

  const salesReady = salesUpload.status === "ready";

  const handleStartOver = () => {
    setSalesUpload(EMPTY_SALES_STATE);
    setInventoryUpload(EMPTY_INVENTORY_STATE);
    setConfirmState("idle");
    setConfirmError(null);
    setViewStep("upload");
  };

  const handleConfirmImport = async () => {
    const parsed = salesUpload.parsed;
    if (!parsed) {
      setConfirmError("No sales data to analyze.");
      return;
    }

    setConfirmError(null);
    setConfirmState("loading");

    const payload = buildSalesPayload(parsed);
    const categoryBlocks = salesUpload.categoryBlocks;

    try {
      const res = await fetch("/api/generate-po", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });

      const body: unknown = await res.json().catch(() => null);

      if (!res.ok) {
        const message =
          typeof body === "object" &&
          body !== null &&
          "error" in body &&
          typeof (body as { error?: unknown }).error === "string"
            ? (body as { error: string }).error
            : `Request failed (${res.status}).`;
        setConfirmError(message);
        setConfirmState("idle");
        return;
      }

      if (!isPoResponse(body)) {
        setConfirmError("Invalid response from server.");
        setConfirmState("idle");
        return;
      }

      const po: PoResponse = body;

      const categoryByKey: Record<string, ProductCategory> = {};
      if (categoryBlocks.length > 0) {
        for (const item of po.items) {
          const detected = classifyItemFromBlocks(categoryBlocks, item.sku, item.name);
          if (detected === DEFAULT_PRODUCT_CATEGORY) continue;
          const skuTrim = item.sku.trim();
          const nameTrim = item.name.trim();
          if (skuTrim.length === 0 && nameTrim.length === 0) continue;
          const key =
            skuTrim.length > 0 ? `sku:${skuTrim}` : `name:${nameTrim}`;
          categoryByKey[key] = detected;
        }
      }

      const saveRes = await fetch("/api/approve-po", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...po, categoryByKey }),
      });

      const saveBody: unknown = await saveRes.json().catch(() => null);

      if (!saveRes.ok) {
        const message =
          typeof saveBody === "object" &&
          saveBody !== null &&
          "error" in saveBody &&
          typeof (saveBody as { error?: unknown }).error === "string"
            ? (saveBody as { error: string }).error
            : `Could not save purchase order (${saveRes.status}).`;
        setConfirmError(message);
        setConfirmState("idle");
        return;
      }

      if (!isApprovePoSuccessBody(saveBody)) {
        setConfirmError("Invalid response when saving purchase order.");
        setConfirmState("idle");
        return;
      }

      try {
        localStorage.removeItem(PENDING_PO_STORAGE_KEY);
      } catch {
        /* non-fatal */
      }

      clearMorningBriefingLocalStorageForStore(storeId);

      setConfirmState("idle");
      if (onImportSuccess !== undefined) {
        onImportSuccess();
      } else {
        router.push("/orders");
      }
    } catch (error: unknown) {
      setConfirmError(error instanceof Error ? error.message : "Something went wrong.");
      setConfirmState("idle");
    }
  };

  return (
    <div className={cn("flex-1 space-y-6", embedded ? "" : "p-10")}>
      {!embedded ? (
        <div className="mx-auto max-w-3xl space-y-3 text-center">
          <h2 className="text-lg font-medium text-[#2C2C2A] dark:text-[#F1EFE8]">Catalog intake</h2>
          <p className="text-[15px] font-normal leading-relaxed text-[#888780] dark:text-[#9E9B92]">
            Start with your sales report. Add an inventory snapshot if you have one — it helps tune recommendations, but
            it is not required. Ventori previews your data before anything is saved.
          </p>
        </div>
      ) : null}

      {viewStep === "upload" ? (
        <div className={cn("mx-auto w-full space-y-6", embedded ? "" : "max-w-3xl")}>
          <SalesUploadZone state={salesUpload} onFileSelected={handleSalesFileSelected} />

          <details className="rounded-[12px] border border-[#E8E6E0] bg-[#F1EFE8] dark:border-[#333331] dark:bg-[#2A2A28] [&_summary::-webkit-details-marker]:hidden">
            <summary className="cursor-pointer list-none px-5 py-4 text-left">
              <span className="text-base font-medium text-[#2C2C2A] dark:text-[#F1EFE8]">Add inventory count</span>
              <span className="mt-1 block text-sm font-normal text-[#888780] dark:text-[#9E9B92]">
                optional — improves recommendations
              </span>
            </summary>
            <div className="border-t border-[#E8E6E0] px-5 pb-5 pt-2 dark:border-[#333331]">
              <InventoryUploadZone state={inventoryUpload} onFileSelected={handleInventoryFileSelected} />
            </div>
          </details>

          {salesReady ? (
            <div className="rounded-[12px] border border-[#E8E6E0] bg-[#F1EFE8] p-5 dark:border-[#333331] dark:bg-[#2A2A28]">
              <p className="text-sm font-normal text-[#2C2C2A] dark:text-[#F1EFE8]">
                Your sales report is ready. Continue to review the summary (still no database upload).
              </p>
              <Button
                className="mt-4 bg-[#2D5A3D] text-white hover:bg-[#244832]"
                onClick={() => setViewStep("review")}
              >
                Review &amp; Save
              </Button>
            </div>
          ) : null}
        </div>
      ) : (
        <section className="mx-auto max-w-2xl space-y-4 rounded-[12px] border border-[#E8E6E0] bg-[#F1EFE8] p-6 dark:border-[#333331] dark:bg-[#2A2A28]">
          <h3 className="text-lg font-medium text-[#2C2C2A] dark:text-[#F1EFE8]">Confirm import review</h3>
          <p className="text-[15px] font-normal leading-relaxed text-[#888780] dark:text-[#9E9B92]">
            Review this summary before continuing. This screen does not write to Supabase yet.
          </p>

          <div className="rounded-[8px] border border-[#E8E6E0] bg-[#FAFAF8] p-4 text-sm dark:border-[#333331] dark:bg-[#1C1C1A]">
            {salesUpload.parsed?.format === "tabular" ? (
              <p className="font-normal text-[#2C2C2A] dark:text-[#F1EFE8]">
                Sales rows to stage:{" "}
                <span className="font-medium">{salesUpload.parsed.csv.rowCount.toLocaleString()}</span>
              </p>
            ) : salesUpload.parsed?.format === "pdf" ? (
              <p className="font-normal text-[#2C2C2A] dark:text-[#F1EFE8]">
                Sales report (PDF): text extracted —{" "}
                <span className="font-medium">{salesUpload.parsed.fullTextLength.toLocaleString()}</span> characters
                across <span className="font-medium">{salesUpload.parsed.pageCount}</span> page
                {salesUpload.parsed.pageCount === 1 ? "" : "s"}
              </p>
            ) : (
              <p className="font-normal text-[#2C2C2A] dark:text-[#F1EFE8]">Sales data: not loaded.</p>
            )}
            <p className="mt-2 font-normal text-[#2C2C2A] dark:text-[#F1EFE8]">
              Inventory snapshot (optional):{" "}
              {inventoryUpload.status === "ready" && inventoryUpload.parsed ? (
                <span className="font-medium">{inventoryUpload.parsed.rowCount.toLocaleString()} rows</span>
              ) : (
                <span className="font-medium text-[#888780]">not added</span>
              )}
            </p>
          </div>

          {confirmState === "loading" ? (
            <AnalyzingState active items={itemNames} estimatedDurationMs={estimatedDurationMs} />
          ) : null}

          {confirmError ? (
            <p className="text-sm font-normal text-[#B7504A]" role="alert">
              {confirmError}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-3">
            <Button
              className="bg-[#2D5A3D] text-white hover:bg-[#244832]"
              disabled={confirmState === "loading"}
              onClick={() => void handleConfirmImport()}
            >
              {confirmState === "loading" ? "Analyzing..." : "Confirm Import"}
            </Button>
            <Button variant="outline" onClick={handleStartOver}>
              Start Over
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
