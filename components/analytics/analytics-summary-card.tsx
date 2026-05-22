"use client";

import { motion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";

import {
  ANALYZING_MESSAGES,
  MESSAGE_INTERVAL_MS,
} from "@/lib/constants/analyzing-messages";
import { cn } from "@/lib/utils";

const STORAGE_PREFIX = "ventori_analytics_summary_";

type PillVariant = 0 | 1 | 2;

const PILL_VARIANT_CLASSES: Record<
  PillVariant,
  { accent: string; pill: string }
> = {
  0: {
    accent: "#2D5A3D",
    pill:
      "bg-[#EBF2ED] text-[#2D5A3D] dark:bg-[#1A3028] dark:text-[#6EBF9A]",
  },
  1: {
    accent: "#B45309",
    pill:
      "bg-[#FEF3C7] text-[#92400E] dark:bg-[#2D1F0A] dark:text-[#FBB040]",
  },
  2: {
    accent: "#991B1B",
    pill:
      "bg-[#FEE2E2] text-[#991B1B] dark:bg-[#2A1818] dark:text-[#FCA5A5]",
  },
};

type ParsedInsight = {
  pillLabel: string;
  bodyText: string;
  variant: PillVariant;
};

export type AnalyticsSummaryPayload = {
  summary: string;
  generated_at: string;
};

function storageKey(storeId: string): string {
  return `${STORAGE_PREFIX}${storeId}`;
}

function parseCached(raw: string | null): AnalyticsSummaryPayload | null {
  if (raw === null || raw.length === 0) return null;
  try {
    const v = JSON.parse(raw) as unknown;
    if (typeof v !== "object" || v === null) return null;
    const o = v as Record<string, unknown>;
    const summary = o.summary;
    const generated_at = o.generated_at;
    if (typeof summary !== "string" || typeof generated_at !== "string") {
      return null;
    }
    return { summary, generated_at };
  } catch {
    return null;
  }
}

function formatGeneratedLabel(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const d = new Date(t);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

function parseSseDataLine(line: string): string | null {
  const prefix = "data: ";
  const t = line.trimEnd();
  if (!t.startsWith(prefix)) return null;
  return t.slice(prefix.length).trim();
}

function parseInsightLine(raw: string, lineIndex: number): ParsedInsight {
  const trimmed = raw.trim();
  const variant = (lineIndex % 3) as PillVariant;
  if (trimmed.length === 0) {
    return { pillLabel: "…", bodyText: "", variant };
  }

  const m = /^(\S+)\s+([^:]+):\s*(.+)$/.exec(trimmed);
  if (m !== null && m[2] !== undefined && m[3] !== undefined) {
    const label = m[2].trim();
    const body = m[3].trim();
    return {
      pillLabel: label.length > 0 ? label.toUpperCase() : "INSIGHT",
      bodyText: body,
      variant,
    };
  }

  return {
    pillLabel: "INSIGHT",
    bodyText: trimmed,
    variant,
  };
}

function detectLegacyCategoryLine(raw: string): ParsedInsight | null {
  const upper = raw.toUpperCase();
  if (
    upper.includes("TOP PERFORMER") ||
    upper.includes("WATCH:") ||
    upper.includes("ACTION:") ||
    upper.includes("TREND:") ||
    upper.includes("ALERT:")
  ) {
    const colonIdx = raw.indexOf(":");
    const tail =
      colonIdx === -1 ? raw.trim() : raw.slice(colonIdx + 1).trim();
    let pill = "INSIGHT";
    if (upper.includes("TOP PERFORMER")) pill = "TOP PERFORMER";
    else if (upper.includes("WATCH")) pill = "WATCH";
    else if (upper.includes("ACTION")) pill = "ACTION";
    else if (upper.includes("TREND")) pill = "TREND";
    else if (upper.includes("ALERT")) pill = "ALERT";
    return {
      pillLabel: pill,
      bodyText: tail,
      variant: 0,
    };
  }
  return null;
}

function splitToLines(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

type InsightCardProps = {
  parsed: ParsedInsight;
  partial: boolean;
  briefingComplete: boolean;
  index: number;
};

function InsightCard(props: InsightCardProps) {
  const { parsed, partial, briefingComplete, index } = props;
  const classes = PILL_VARIANT_CLASSES[parsed.variant];
  const animateTarget = briefingComplete
    ? { opacity: 1, y: 0, scale: [0.98, 1] }
    : { opacity: 1, y: 0, scale: 1 };

  return (
    <motion.div
      initial={{ opacity: 0, y: 4, scale: 1 }}
      animate={animateTarget}
      transition={{
        duration: 0.2,
        ease: "easeOut",
        delay: briefingComplete ? index * 0.04 : 0,
      }}
      className={cn(
        "rounded-[8px] border border-[#E5E3DC] bg-[#FFFFFF] dark:border-[#333331] dark:bg-[#262624]",
        partial && "animate-pulse",
      )}
      style={{
        borderLeft: `3px solid ${classes.accent}`,
        padding: "12px 16px",
      }}
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span
          className={cn(
            "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 font-medium tracking-[0.06em] uppercase",
            classes.pill,
            "text-[10px]",
          )}
        >
          {parsed.pillLabel}
        </span>
        <span
          className="text-[13px] leading-[1.5] text-[#1A1915] dark:text-[#F1EFE8]"
        >
          {parsed.bodyText}
          {partial ? (
            <span
              className="animate-analytics-stream-cursor ml-px inline-block font-medium text-[#2D5A3D]"
              aria-hidden
            >
              |
            </span>
          ) : null}
        </span>
      </div>
    </motion.div>
  );
}

function InsightStack(props: {
  text: string;
  streaming: boolean;
  briefingComplete: boolean;
}) {
  const { text, streaming, briefingComplete } = props;
  const lines = splitToLines(text);
  if (lines.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      {lines.map((line, i) => {
        const isLast = i === lines.length - 1;
        const partial = streaming && isLast;
        const legacy = detectLegacyCategoryLine(line);
        const parsed =
          legacy ?? parseInsightLine(line, i);
        return (
          <InsightCard
            key={i}
            index={i}
            parsed={parsed}
            partial={partial}
            briefingComplete={briefingComplete}
          />
        );
      })}
    </div>
  );
}

export function AnalyticsSummaryCard(props: { storeId: string }) {
  const [cached, setCached] = useState<AnalyticsSummaryPayload | null>(null);
  const [live, setLive] = useState<AnalyticsSummaryPayload | null>(null);
  const [streamingText, setStreamingText] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messageIndex, setMessageIndex] = useState(0);
  const [briefingComplete, setBriefingComplete] = useState(false);

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const raw = window.localStorage.getItem(storageKey(props.storeId));
        setCached(parseCached(raw));
      } catch {
        setCached(null);
      }
    });
  }, [props.storeId]);

  useEffect(() => {
    if (!streaming) return;
    const id = window.setInterval(() => {
      setMessageIndex((i) => (i + 1) % ANALYZING_MESSAGES.length);
    }, MESSAGE_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [streaming]);

  const display = live ?? cached;
  const sourceText =
    streaming || streamingText.length > 0
      ? streamingText
      : (display?.summary ?? "");
  const hasInsights = sourceText.trim().length > 0;

  const handleGenerate = useCallback(async () => {
    setStreaming(true);
    setStreamingText("");
    setError(null);
    setMessageIndex(0);
    setBriefingComplete(false);

    let accumulated = "";

    try {
      const res = await fetch("/api/generate-analytics-summary", {
        method: "POST",
      });

      if (!res.ok) {
        let msg = `Request failed (${res.status}).`;
        try {
          const body: unknown = await res.json();
          if (
            typeof body === "object" &&
            body !== null &&
            typeof (body as { error?: unknown }).error === "string"
          ) {
            msg = (body as { error: string }).error;
          }
        } catch {
          /* ignore */
        }
        setError(msg);
        return;
      }

      const reader = res.body?.getReader();
      if (reader === undefined) {
        setError("No response body.");
        return;
      }

      const decoder = new TextDecoder();
      let buffer = "";

      outer: while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        while (true) {
          const boundary = buffer.indexOf("\n\n");
          if (boundary === -1) break;

          const rawEvent = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);

          const lines = rawEvent.split("\n");
          for (const line of lines) {
            const payload = parseSseDataLine(line);
            if (payload === null) continue;

            if (payload === "[DONE]") {
              break outer;
            }

            let parsed: unknown;
            try {
              parsed = JSON.parse(payload) as unknown;
            } catch {
              continue;
            }

            if (
              typeof parsed === "object" &&
              parsed !== null &&
              "error" in parsed &&
              typeof (parsed as { error: unknown }).error === "string"
            ) {
              setError((parsed as { error: string }).error);
              return;
            }

            if (typeof parsed === "string") {
              accumulated += parsed;
              setStreamingText(accumulated);
            }
          }
        }
      }

      const trimmed = accumulated.trim();
      if (trimmed.length === 0) {
        setError("Empty summary.");
        return;
      }

      const generated_at = new Date().toISOString();
      const payload: AnalyticsSummaryPayload = {
        summary: trimmed,
        generated_at,
      };
      setLive(payload);
      try {
        window.localStorage.setItem(
          storageKey(props.storeId),
          JSON.stringify(payload),
        );
      } catch {
        /* ignore quota */
      }
    } catch {
      setError("Network error. Try again.");
    } finally {
      setStreaming(false);
      window.setTimeout(() => {
        setBriefingComplete(true);
      }, 300);
    }
  }, [props.storeId]);

  const timestampLabel = display
    ? formatGeneratedLabel(display.generated_at)
    : "";

  const showBriefingFooter =
    !streaming && hasInsights && (briefingComplete || live !== null);

  return (
    <div className="rounded-[12px] border border-[#E5E3DC] bg-[#FFFFFF] px-8 py-6 shadow-card dark:border-[#333331] dark:bg-[#262624] dark:shadow-none">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[13px] leading-[1.5] text-[#6B6960] dark:text-[#9E9B92]">
            Plain-language takeaways from your purchase order history.
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <button
            type="button"
            disabled={streaming}
            onClick={handleGenerate}
            className={cn(
              "rounded-[8px] border border-[#E5E3DC] bg-[#FFFFFF] px-4 py-2 text-[13px] font-medium text-[#1A1915] transition-colors hover:bg-[#F7F6F3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D5A3D]/40 dark:border-[#444441] dark:bg-[#2A2A28] dark:text-[#F1EFE8] dark:hover:bg-[#333331]",
              streaming &&
                "cursor-not-allowed opacity-50 hover:bg-[#FFFFFF] dark:hover:bg-[#2A2A28]",
            )}
          >
            {streaming ? "Analyzing..." : "Generate with Ventori AI"}
          </button>
          {streaming ? (
            <p className="max-w-[240px] text-right text-[12px] font-normal text-[#888780]">
              {ANALYZING_MESSAGES[messageIndex]}
            </p>
          ) : null}
        </div>
      </div>

      {error !== null ? (
        <p className="mt-4 text-[13px] text-[#B45309]" role="alert">
          {error}
        </p>
      ) : null}

      {hasInsights ? (
        <div className="mt-6">
          <InsightStack
            text={sourceText}
            streaming={streaming}
            briefingComplete={briefingComplete}
          />
          {showBriefingFooter ? (
            <p
              className="mt-3 text-[#9E9B92]"
              style={{ fontSize: "11px" }}
            >
              {live !== null
                ? "Briefing complete · just now"
                : timestampLabel.length > 0
                  ? `Saved · ${timestampLabel}`
                  : null}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="mt-6 text-[13px] leading-[1.5] text-[#9E9B92]">
          Click Generate with Ventori AI to get intelligent insights from your purchase history.
        </p>
      )}
    </div>
  );
}
