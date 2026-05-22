"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, CircleHelp, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import { RankingsControlDropdown } from "@/components/analytics/rankings-control-dropdown";
import { Button } from "@/components/ui/button";
import type {
  AttentionFlagKind,
  AttentionItem,
  CatalogProductRow,
  ReorderSignal,
} from "@/lib/inventory/server-data";
import {
  categoryBadgeMeta,
  PRODUCT_CATEGORY_LABELS,
  PRODUCT_CATEGORY_VALUES,
  type ProductCategory,
} from "@/lib/products/category";
import { cn } from "@/lib/utils";

const PRODUCT_NAME_MAX = 28;

const DAYS_TOOLTIP =
  "Estimated from order history. Add actual stock counts in settings for more accurate calculations.";

const REORDER_POINT_TOOLTIP =
  "Reorder Point = (avg daily sales × lead time) + safety stock buffer. Set your lead time in Settings for more accurate results.";

type CatalogSortOption =
  | "most_ordered"
  | "least_ordered"
  | "most_units_recommended"
  | "needs_attention_first"
  | "recent_order"
  | "oldest_order"
  | "alphabetical";

const SORT_OPTIONS: { value: CatalogSortOption; label: string }[] = [
  { value: "most_ordered", label: "Most ordered (default)" },
  { value: "least_ordered", label: "Least ordered" },
  { value: "most_units_recommended", label: "Most units recommended" },
  { value: "needs_attention_first", label: "Needs attention first" },
  { value: "recent_order", label: "Recently ordered" },
  { value: "oldest_order", label: "Oldest order" },
  { value: "alphabetical", label: "Alphabetical" },
];

const CATALOG_HASH_PREFIX = "#catalog-product-";

const FLASH_HOLD_MS = 2500;
const FLASH_FADE_MS = 800;
const FLASH_TOTAL_MS = FLASH_HOLD_MS + FLASH_FADE_MS;

/** Lets staggered row intro (Framer) paint before scroll/flash so the row exists in the DOM. */
const HIGHLIGHT_FLASH_DELAY_MS = 160;

const ATTENTION_FLAG_SORT_ORDER: AttentionFlagKind[] = [
  "reorder_soon",
  "review",
  "first_order_only",
];

function attentionPriorityMap(items: AttentionItem[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const item of items) {
    const idx = ATTENTION_FLAG_SORT_ORDER.indexOf(item.flag);
    m.set(item.productId, idx >= 0 ? idx : 3);
  }
  return m;
}

function parseCatalogProductHash(hash: string): string | null {
  if (!hash.startsWith(CATALOG_HASH_PREFIX)) return null;
  const id = hash.slice(CATALOG_HASH_PREFIX.length);
  return id.length > 0 ? id : null;
}

const sectionHeading =
  "text-[13px] font-medium uppercase tracking-[0.06em] text-[#9E9B92]";

const ADD_PRODUCT_FORM_ID = "inv-add-product-form";

const addProductPanelTransition = { duration: 0.2 } as const;

function truncateName(name: string): { display: string; full: string } {
  if (name.length <= PRODUCT_NAME_MAX) {
    return { display: name, full: name };
  }
  return { display: `${name.slice(0, PRODUCT_NAME_MAX)}…`, full: name };
}

function lastOrderedMs(row: CatalogProductRow): number | null {
  if (row.lastOrderedDate === null || row.lastOrderedDate.length === 0) {
    return null;
  }
  const t = Date.parse(row.lastOrderedDate);
  return Number.isNaN(t) ? null : t;
}

function compareRows(
  a: CatalogProductRow,
  b: CatalogProductRow,
  sort: CatalogSortOption,
  attentionPriority: Map<string, number>,
): number {
  const tieSku = a.sku.localeCompare(b.sku, undefined, { sensitivity: "base" });
  switch (sort) {
    case "most_ordered":
      return b.timesOrdered - a.timesOrdered || tieSku;
    case "least_ordered":
      return a.timesOrdered - b.timesOrdered || tieSku;
    case "most_units_recommended":
      return b.totalUnitsRecommended - a.totalUnitsRecommended || tieSku;
    case "needs_attention_first": {
      const ra = attentionPriority.get(a.productId) ?? 3;
      const rb = attentionPriority.get(b.productId) ?? 3;
      if (ra !== rb) return ra - rb;
      return tieSku;
    }
    case "recent_order": {
      const tb = lastOrderedMs(b);
      const ta = lastOrderedMs(a);
      if (tb === null && ta === null) return tieSku;
      if (tb === null) return -1;
      if (ta === null) return 1;
      return tb - ta || tieSku;
    }
    case "oldest_order": {
      const tb = lastOrderedMs(b);
      const ta = lastOrderedMs(a);
      if (tb === null && ta === null) return tieSku;
      if (ta === null) return -1;
      if (tb === null) return 1;
      return ta - tb || tieSku;
    }
    case "alphabetical":
      return (
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) ||
        tieSku
      );
    default: {
      const _exhaustive: never = sort;
      return _exhaustive;
    }
  }
}

type CategoryFilter = "all" | "products" | "raw_materials" | "parts";

const CATEGORY_FILTERS: { value: CategoryFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "products", label: "Products" },
  { value: "raw_materials", label: "Raw materials" },
  { value: "parts", label: "Parts" },
];

function matchesCategoryFilter(
  category: ProductCategory,
  filter: CategoryFilter,
): boolean {
  switch (filter) {
    case "all":
      return true;
    case "products":
      return category === "finished_good" || category === "third_party";
    case "raw_materials":
      return category === "raw_material";
    case "parts":
      return category === "part";
    default: {
      const _exhaustive: never = filter;
      return _exhaustive;
    }
  }
}

function categoryBadgeClass(category: ProductCategory): string {
  const meta = categoryBadgeMeta(category);
  switch (meta.tone) {
    case "amber":
      return "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/60 dark:bg-[#2D1F0A] dark:text-[#FBB040]";
    case "muted":
      return "border-[#E5E3DC] bg-[#F1EFE8] text-[#6B6960] dark:border-[#333331] dark:bg-[#2A2A28] dark:text-[#9E9B92]";
    case "none":
      return "border-transparent bg-transparent text-[#9E9B92]";
    default: {
      const _exhaustive: never = meta.tone;
      return _exhaustive;
    }
  }
}

interface CategoryCellProps {
  productId: string;
  category: ProductCategory;
  pending: boolean;
  onChange: (productId: string, next: ProductCategory) => void;
}

function isScrollableOverflow(value: string): boolean {
  return /^(auto|scroll|overlay)$/.test(value);
}

function CategoryCell({ productId, category, pending, onChange }: CategoryCellProps) {
  const [open, setOpen] = useState(false);
  const [panelPos, setPanelPos] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const meta = categoryBadgeMeta(category);

  const updatePanelPosition = useCallback(() => {
    const btn = triggerRef.current;
    if (btn === null) return;
    const rect = btn.getBoundingClientRect();
    setPanelPos({
      top: rect.bottom + 4,
      left: rect.left,
      width: Math.max(rect.width, 160),
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePanelPosition();
  }, [open, updatePanelPosition]);

  useEffect(() => {
    if (!open) return;
    const update = () => {
      updatePanelPosition();
    };
    window.addEventListener("resize", update);
    const scrollParents: HTMLElement[] = [];
    let el: HTMLElement | null = triggerRef.current;
    while (el !== null) {
      const style = window.getComputedStyle(el);
      if (
        isScrollableOverflow(style.overflowY) ||
        isScrollableOverflow(style.overflowX)
      ) {
        scrollParents.push(el);
        el.addEventListener("scroll", update, { passive: true });
      }
      el = el.parentElement;
    }
    return () => {
      window.removeEventListener("resize", update);
      for (const p of scrollParents) {
        p.removeEventListener("scroll", update);
      }
    };
  }, [open, updatePanelPosition]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || panelRef.current?.contains(t)) {
        return;
      }
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const triggerLabel = meta.label ?? "Set category";
  const isDefault = meta.tone === "none";

  const categoryDropdown =
    typeof document !== "undefined" && open && panelPos !== null
      ? createPortal(
          <motion.div
            ref={panelRef}
            role="listbox"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.12, ease: "easeOut" }}
            style={{
              position: "fixed",
              top: panelPos.top,
              left: panelPos.left,
              width: panelPos.width,
              zIndex: 200,
            }}
            className="overflow-hidden rounded-[8px] border border-[#E5E3DC] bg-white shadow-lg dark:border-[#333331] dark:bg-[#262624]"
          >
            <div className="max-h-[min(280px,calc(100vh-24px))] overflow-y-auto py-1">
              {PRODUCT_CATEGORY_VALUES.map((value) => (
                <button
                  key={value}
                  type="button"
                  role="option"
                  aria-selected={value === category}
                  onClick={() => {
                    setOpen(false);
                    if (value !== category) {
                      onChange(productId, value);
                    }
                  }}
                  className={cn(
                    "flex w-full px-3 py-2 text-left text-[12px] text-[#1A1915] dark:text-[#F1EFE8]",
                    value === category
                      ? "bg-[#F1EFE8] dark:bg-[#2A2A28]"
                      : "hover:bg-[#FAFAF8] dark:hover:bg-[#2A2A28]",
                  )}
                >
                  {PRODUCT_CATEGORY_LABELS[value]}
                </button>
              ))}
            </div>
          </motion.div>,
          document.body,
        )
      : null;

  return (
    <div className="relative inline-flex min-w-0 max-w-full">
      <button
        ref={triggerRef}
        type="button"
        disabled={pending}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "inline-flex min-w-0 max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors",
          categoryBadgeClass(category),
          isDefault
            ? "border-dashed border-[#E5E3DC] text-[#9E9B92] hover:border-[#2D5A3D] hover:text-[#2C2C2A] dark:border-[#333331] dark:hover:border-[#6EBF9A] dark:hover:text-[#F1EFE8]"
            : "hover:opacity-80",
          pending ? "cursor-progress opacity-60" : "cursor-pointer",
        )}
      >
        <span className="min-w-0 truncate">{triggerLabel}</span>
        <ChevronDown
          className={cn(
            "size-3 shrink-0 transition-transform duration-150 ease-out",
            open ? "rotate-180" : "rotate-0",
          )}
          aria-hidden
        />
      </button>
      {categoryDropdown}
    </div>
  );
}

function reorderBadgeClass(signal: ReorderSignal): string {
  switch (signal) {
    case "order_soon":
      return "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/60 dark:bg-[#2D1F0A] dark:text-[#FBB040]";
    case "healthy":
      return "border-[#C5DCC8] bg-[#EBF2ED] text-[#2D5A3D] dark:border-[#1A3028] dark:bg-[#1A3028] dark:text-[#6EBF9A]";
    case "overstocked":
      return "border-[#E5E3DC] bg-[#F7F6F3] text-[#9E9B92] dark:border-[#333331] dark:bg-[#2A2A28] dark:text-[#9E9B92]";
    case "none":
      return "border-transparent bg-transparent text-[#9E9B92]";
    default: {
      const _e: never = signal;
      return _e;
    }
  }
}

function formatAvg(n: number | null): string {
  if (n === null) return "—";
  if (!Number.isFinite(n)) return "—";
  return n >= 10 ? n.toFixed(0) : n.toFixed(1);
}

function formatLastOrdered(iso: string | null): string {
  if (iso === null || iso.length === 0) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

const layoutEaseInOut = [0.42, 0, 0.58, 1] as const;

export function ProductCatalogSection(props: {
  rows: CatalogProductRow[];
  productCount: number;
  attentionItems: AttentionItem[];
}) {
  const { rows, productCount, attentionItems } = props;
  const router = useRouter();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<CatalogSortOption>("most_ordered");
  const [sortOpen, setSortOpen] = useState(false);
  const [addProductOpen, setAddProductOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [categoryOverrides, setCategoryOverrides] = useState<
    Record<string, ProductCategory>
  >({});
  const [pendingCategoryIds, setPendingCategoryIds] = useState<Set<string>>(
    () => new Set<string>(),
  );

  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ sku?: string; name?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [flashProductId, setFlashProductId] = useState<string | null>(null);
  const [flashFading, setFlashFading] = useState(false);
  const [introComplete, setIntroComplete] = useState(false);
  const flashHoldTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashEndTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const highlightFlashAppliedRef = useRef<string | null>(null);

  const attentionPriority = useMemo(() => attentionPriorityMap(attentionItems), [attentionItems]);

  const handleCategoryChange = useCallback(
    (productId: string, next: ProductCategory) => {
      setCategoryOverrides((prev) => ({ ...prev, [productId]: next }));
      setPendingCategoryIds((prev) => {
        const copy = new Set(prev);
        copy.add(productId);
        return copy;
      });
      void (async () => {
        try {
          const res = await fetch(`/api/products/${productId}`, {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ category: next }),
          });
          if (!res.ok) {
            setCategoryOverrides((prev) => {
              const copy = { ...prev };
              delete copy[productId];
              return copy;
            });
          } else {
            router.refresh();
          }
        } catch {
          setCategoryOverrides((prev) => {
            const copy = { ...prev };
            delete copy[productId];
            return copy;
          });
        } finally {
          setPendingCategoryIds((prev) => {
            const copy = new Set(prev);
            copy.delete(productId);
            return copy;
          });
        }
      })();
    },
    [router],
  );

  const clearFlashTimeouts = useCallback(() => {
    if (flashHoldTimeoutRef.current !== null) {
      clearTimeout(flashHoldTimeoutRef.current);
      flashHoldTimeoutRef.current = null;
    }
    if (flashEndTimeoutRef.current !== null) {
      clearTimeout(flashEndTimeoutRef.current);
      flashEndTimeoutRef.current = null;
    }
  }, []);

  const scheduleRowFlash = useCallback(
    (productId: string | null) => {
      clearFlashTimeouts();
      setFlashFading(false);
      setFlashProductId(productId);
      if (productId !== null) {
        flashHoldTimeoutRef.current = setTimeout(() => {
          setFlashFading(true);
          flashHoldTimeoutRef.current = null;
        }, FLASH_HOLD_MS);
        flashEndTimeoutRef.current = setTimeout(() => {
          setFlashProductId(null);
          setFlashFading(false);
          flashEndTimeoutRef.current = null;
        }, FLASH_TOTAL_MS);
      }
    },
    [clearFlashTimeouts],
  );

  const highlightSkuParam = searchParams.get("highlight");

  useEffect(() => {
    const syncHashFlash = () => {
      const highlightBusy =
        (highlightSkuParam?.trim() ?? "").length > 0;
      if (highlightBusy) {
        return;
      }
      const id = parseCatalogProductHash(window.location.hash);
      scheduleRowFlash(id);
    };

    syncHashFlash();
    window.addEventListener("hashchange", syncHashFlash);
    return () => {
      window.removeEventListener("hashchange", syncHashFlash);
      clearFlashTimeouts();
    };
  }, [clearFlashTimeouts, highlightSkuParam, scheduleRowFlash]);

  useEffect(() => {
    const trimmed = highlightSkuParam?.trim() ?? "";
    if (trimmed.length === 0) {
      highlightFlashAppliedRef.current = null;
      return;
    }
    if (highlightFlashAppliedRef.current === trimmed) {
      return;
    }
    const normalized = trimmed.toLowerCase();
    const match = rows.find(
      (r) =>
        r.sku !== "—" &&
        r.sku.trim().toLowerCase() === normalized,
    );
    if (match === undefined) {
      return;
    }

    const flashTimer = window.setTimeout(() => {
      highlightFlashAppliedRef.current = trimmed;
      scheduleRowFlash(match.productId);
      requestAnimationFrame(() => {
        document
          .getElementById(`catalog-product-${match.productId}`)
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }, HIGHLIGHT_FLASH_DELAY_MS);

    return () => {
      window.clearTimeout(flashTimer);
    };
  }, [highlightSkuParam, rows, scheduleRowFlash]);

  const filteredSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = rows;
    if (categoryFilter !== "all") {
      list = list.filter((r) => {
        const category = categoryOverrides[r.productId] ?? r.category;
        return matchesCategoryFilter(category, categoryFilter);
      });
    }
    if (q.length > 0) {
      list = list.filter((r) => {
        const skuL = r.sku.toLowerCase();
        const nameL = r.name.toLowerCase();
        return skuL.includes(q) || nameL.includes(q);
      });
    }
    const copy = [...list];
    copy.sort((a, b) => compareRows(a, b, sort, attentionPriority));
    return copy;
  }, [rows, query, sort, attentionPriority, categoryFilter, categoryOverrides]);

  const introGateComplete =
    introComplete || filteredSorted.length === 0;

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const nextErrors: { sku?: string; name?: string } = {};
    const skuTrim = sku.trim();
    const nameTrim = name.trim();
    if (skuTrim.length === 0) nextErrors.sku = "SKU is required.";
    if (nameTrim.length === 0) nextErrors.name = "Name is required.";
    setFieldErrors(nextErrors);
    if (nextErrors.sku !== undefined || nextErrors.name !== undefined) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/products/create", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sku: skuTrim,
          name: nameTrim,
          unit: unit.trim().length > 0 ? unit.trim() : undefined,
        }),
      });
      const body: unknown = await res.json().catch(() => null);
      if (res.status === 409) {
        setFormError("A product with this SKU already exists.");
        setSubmitting(false);
        return;
      }
      if (!res.ok) {
        const msg =
          typeof body === "object" &&
          body !== null &&
          "error" in body &&
          typeof (body as { error?: unknown }).error === "string"
            ? (body as { error: string }).error
            : `Could not create product (${res.status}).`;
        setFormError(msg);
        setSubmitting(false);
        return;
      }
      setSku("");
      setName("");
      setUnit("");
      setAddProductOpen(false);
      router.refresh();
    } catch {
      setFormError("Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="space-y-6 px-10 pt-10">
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className={sectionHeading}>Product catalog</h2>
            <p className="text-[14px] font-normal text-[#6B6960] dark:text-[#9E9B92]">
              {productCount.toLocaleString()} products tracked
            </p>
          </div>
          <Button
            type="button"
            size="lg"
            aria-expanded={addProductOpen}
            aria-controls={ADD_PRODUCT_FORM_ID}
            onClick={() => setAddProductOpen((open) => !open)}
            className="h-9 shrink-0 bg-[#2D5A3D] text-white hover:bg-[#244832]"
          >
            Add product
          </Button>
        </div>

        <AnimatePresence initial={false}>
          {addProductOpen ? (
            <motion.div
              key="add-product-panel"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={addProductPanelTransition}
              className="overflow-hidden"
            >
              <form
                id={ADD_PRODUCT_FORM_ID}
                onSubmit={(ev) => void handleAddProduct(ev)}
                className="flex flex-wrap items-end gap-3 rounded-[12px] border border-[#E5E3DC] bg-[#FAFAF8] p-4 dark:border-[#333331] dark:bg-[#1C1C1A]"
              >
                <div className="flex min-w-[140px] flex-col gap-1">
                  <label htmlFor="inv-add-sku" className="text-[12px] text-[#9E9B92]">
                    SKU<span className="text-[#B7504A]">*</span>
                  </label>
                  <input
                    id="inv-add-sku"
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    autoComplete="off"
                    className={cn(
                      "h-9 rounded-[8px] border border-[#E5E3DC] bg-white px-3 text-[13px] text-[#1A1915] outline-none focus-visible:border-[#2D5A3D] dark:border-[#444441] dark:bg-[#2A2A28] dark:text-[#F1EFE8]",
                      fieldErrors.sku !== undefined
                        ? "border-[#B7504A] dark:border-[#B7504A]"
                        : "",
                    )}
                    disabled={submitting}
                  />
                  {fieldErrors.sku !== undefined ? (
                    <span className="text-[11px] text-[#B7504A]">{fieldErrors.sku}</span>
                  ) : null}
                </div>
                <div className="flex min-w-[180px] flex-1 flex-col gap-1">
                  <label htmlFor="inv-add-name" className="text-[12px] text-[#9E9B92]">
                    Name<span className="text-[#B7504A]">*</span>
                  </label>
                  <input
                    id="inv-add-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="off"
                    className={cn(
                      "h-9 w-full min-w-0 rounded-[8px] border border-[#E5E3DC] bg-white px-3 text-[13px] text-[#1A1915] outline-none focus-visible:border-[#2D5A3D] dark:border-[#444441] dark:bg-[#2A2A28] dark:text-[#F1EFE8]",
                      fieldErrors.name !== undefined
                        ? "border-[#B7504A] dark:border-[#B7504A]"
                        : "",
                    )}
                    disabled={submitting}
                  />
                  {fieldErrors.name !== undefined ? (
                    <span className="text-[11px] text-[#B7504A]">{fieldErrors.name}</span>
                  ) : null}
                </div>
                <div className="flex min-w-[120px] flex-col gap-1">
                  <label htmlFor="inv-add-unit" className="text-[12px] text-[#9E9B92]">
                    Unit
                  </label>
                  <input
                    id="inv-add-unit"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    autoComplete="off"
                    className="h-9 rounded-[8px] border border-[#E5E3DC] bg-white px-3 text-[13px] text-[#1A1915] outline-none focus-visible:border-[#2D5A3D] dark:border-[#444441] dark:bg-[#2A2A28] dark:text-[#F1EFE8]"
                    disabled={submitting}
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  disabled={submitting}
                  onClick={() => {
                    setAddProductOpen(false);
                    setFieldErrors({});
                    setFormError(null);
                  }}
                  className="h-9 border-[#E5E3DC] bg-white text-[#2C2C2A] hover:bg-[#F7F6F3] dark:border-[#333331] dark:bg-[#262624] dark:text-[#F1EFE8] dark:hover:bg-[#2A2A28]"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={submitting}
                  size="lg"
                  className="h-9 bg-[#2D5A3D] text-white hover:bg-[#244832]"
                >
                  {submitting ? "Adding…" : "Add product"}
                </Button>
                {formError !== null ? (
                  <p className="w-full text-[13px] text-[#B7504A]" role="alert">
                    {formError}
                  </p>
                ) : null}
              </form>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by category">
        {CATEGORY_FILTERS.map((opt) => {
          const active = categoryFilter === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setCategoryFilter(opt.value)}
              aria-pressed={active}
              className={cn(
                "inline-flex items-center rounded-full border px-3 py-1 text-[12px] font-medium transition-colors",
                active
                  ? "border-[#2D5A3D] bg-[#EBF2ED] text-[#2D5A3D] dark:border-[#1A3028] dark:bg-[#1A3028] dark:text-[#6EBF9A]"
                  : "border-[#E5E3DC] bg-white text-[#6B6960] hover:border-[#2D5A3D] hover:text-[#2C2C2A] dark:border-[#333331] dark:bg-[#262624] dark:text-[#9E9B92] dark:hover:border-[#6EBF9A] dark:hover:text-[#F1EFE8]",
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <div className="relative min-w-[200px] flex-1">
          <label htmlFor="inv-catalog-search" className="sr-only">
            Search catalog
          </label>
          <input
            id="inv-catalog-search"
            type="search"
            placeholder="Search by SKU or name…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-9 w-full rounded-[8px] border border-[#E5E3DC] bg-white py-2 pr-9 pl-3 text-[13px] text-[#1A1915] outline-none focus-visible:border-[#2D5A3D] dark:border-[#444441] dark:bg-[#2A2A28] dark:text-[#F1EFE8]"
          />
          <AnimatePresence>
            {query.length > 0 ? (
              <motion.button
                type="button"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-[#9E9B92] hover:bg-[#F1EFE8] hover:text-[#2C2C2A] dark:hover:bg-[#2A2A28] dark:hover:text-[#F1EFE8]"
                aria-label="Clear search"
                onClick={() => setQuery("")}
              >
                <X className="size-4" />
              </motion.button>
            ) : null}
          </AnimatePresence>
        </div>
        <RankingsControlDropdown
          labelText="Sort by"
          value={sort}
          options={SORT_OPTIONS}
          onChange={setSort}
          isOpen={sortOpen}
          onOpenChange={setSortOpen}
        />
      </div>

      <div className="overflow-x-auto rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] shadow-card dark:border-[#333331] dark:bg-[#262624] dark:shadow-none">
        <table className="w-full min-w-[1240px] border-collapse text-left text-[13px]">
          <thead>
            <tr className="border-b border-[#E5E3DC] bg-[#F7F6F3] dark:border-[#333331] dark:bg-[#2A2A28]">
              <th className="px-4 py-3 font-medium text-[#6B6960] dark:text-[#9E9B92]">SKU</th>
              <th className="px-4 py-3 font-medium text-[#6B6960] dark:text-[#9E9B92]">Product name</th>
              <th className="px-4 py-3 font-medium text-[#6B6960] dark:text-[#9E9B92]">Category</th>
              <th className="px-4 py-3 font-medium text-[#6B6960] dark:text-[#9E9B92]">Times ordered</th>
              <th className="px-4 py-3 font-medium text-[#6B6960] dark:text-[#9E9B92]">Total units recommended</th>
              <th className="px-4 py-3 font-medium text-[#6B6960] dark:text-[#9E9B92]">Avg. recommended / PO</th>
              <th className="px-4 py-3 font-medium text-[#6B6960] dark:text-[#9E9B92]">
                <span className="inline-flex items-center gap-1">
                  Est. days on hand
                  <button
                    type="button"
                    className="inline-flex rounded p-0.5 text-[#9E9B92] hover:bg-[#F1EFE8] hover:text-[#2C2C2A] dark:hover:bg-[#2A2A28] dark:hover:text-[#F1EFE8]"
                    title={DAYS_TOOLTIP}
                    aria-label={DAYS_TOOLTIP}
                  >
                    <CircleHelp className="size-3.5 shrink-0" aria-hidden />
                  </button>
                </span>
              </th>
              <th className="min-w-[200px] px-4 py-3 font-medium text-[#6B6960] dark:text-[#9E9B92]">
                <span className="inline-flex items-center gap-1">
                  Reorder point
                  <button
                    type="button"
                    className="inline-flex rounded p-0.5 text-[#9E9B92] hover:bg-[#F1EFE8] hover:text-[#2C2C2A] dark:hover:bg-[#2A2A28] dark:hover:text-[#F1EFE8]"
                    title={REORDER_POINT_TOOLTIP}
                    aria-label={REORDER_POINT_TOOLTIP}
                  >
                    <CircleHelp className="size-3.5 shrink-0" aria-hidden />
                  </button>
                </span>
              </th>
              <th className="px-4 py-3 font-medium text-[#6B6960] dark:text-[#9E9B92]">Reorder signal</th>
              <th className="px-4 py-3 font-medium text-[#6B6960] dark:text-[#9E9B92]">Last ordered</th>
            </tr>
          </thead>
          <tbody>
            <AnimatePresence initial={false}>
              {filteredSorted.map((row, rowIndex) => {
                const tn = truncateName(row.name);
                const isFlashRow = flashProductId === row.productId;
                const isLastIntroRow =
                  filteredSorted.length > 0 &&
                  rowIndex === filteredSorted.length - 1 &&
                  !introComplete;
                const transition = introGateComplete
                  ? {
                      layout: { duration: 0.3, ease: layoutEaseInOut },
                      opacity: { duration: 0.15 },
                      y: { duration: 0.15 },
                    }
                  : {
                      layout: { duration: 0.3, ease: layoutEaseInOut },
                      opacity: {
                        delay: rowIndex * 0.04,
                        duration: 0.18,
                        ease: "easeOut" as const,
                      },
                      y: {
                        delay: rowIndex * 0.04,
                        duration: 0.18,
                        ease: "easeOut" as const,
                      },
                    };
                return (
                  <motion.tr
                    key={row.productId}
                    layout="position"
                    layoutId={row.productId}
                    id={`catalog-product-${row.productId}`}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{
                      opacity: 0,
                      transition: { duration: 0.15 },
                    }}
                    transition={transition}
                    onAnimationComplete={() => {
                      if (isLastIntroRow) {
                        setIntroComplete(true);
                      }
                    }}
                    className={cn(
                      "scroll-mt-28 border-b border-[#F1EFE8] last:border-b-0 hover:bg-[#F7F6F3] dark:border-[#333331] dark:hover:bg-[#2A2A28]",
                      isFlashRow ? "inv-catalog-hash-flash" : undefined,
                      isFlashRow && flashFading ? "inv-catalog-hash-flash--fade" : undefined,
                    )}
                  >
                  <td className="whitespace-nowrap px-4 py-3 font-medium text-[#1A1915] dark:text-[#F1EFE8]">
                    {row.sku}
                  </td>
                  <td className="max-w-[220px] px-4 py-3 text-[#2C2C2A] dark:text-[#F1EFE8]" title={tn.full}>
                    {tn.display}
                  </td>
                  <td className="min-w-[140px] whitespace-nowrap px-4 py-3 align-middle">
                    <CategoryCell
                      productId={row.productId}
                      category={categoryOverrides[row.productId] ?? row.category}
                      pending={pendingCategoryIds.has(row.productId)}
                      onChange={handleCategoryChange}
                    />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-[#2C2C2A] dark:text-[#F1EFE8]">
                    {row.timesOrdered.toLocaleString()}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-[#2C2C2A] dark:text-[#F1EFE8]">
                    {row.totalUnitsRecommended.toLocaleString()}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-[#2C2C2A] dark:text-[#F1EFE8]">
                    {formatAvg(row.avgRecommendedPerPo)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-[#2C2C2A] dark:text-[#F1EFE8]">
                    {row.estDaysOnHandLabel}
                  </td>
                  <td className="min-w-[200px] px-4 py-3 text-[#2C2C2A] dark:text-[#F1EFE8]">
                    {row.reorderPointLine === null ? (
                      "—"
                    ) : (
                      <span>
                        {row.reorderPointLine}
                        {row.reorderPointUsesDefaultLeadTime ? (
                          <span className="text-[#9E9B92]"> (using default lead time)</span>
                        ) : null}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        "inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium",
                        reorderBadgeClass(row.reorderSignal),
                      )}
                    >
                      {row.reorderSignalLabel}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-[#2C2C2A] dark:text-[#F1EFE8]">
                    {formatLastOrdered(row.lastOrderedDate)}
                  </td>
                  </motion.tr>
                );
              })}
            </AnimatePresence>
          </tbody>
        </table>
      </div>

      <p className="text-[12px] leading-relaxed text-[#9E9B92]">
        Metrics are calculated from your purchase order history in Ventori. Days on hand estimates improve as more orders
        are recorded.
      </p>
    </section>
  );
}
