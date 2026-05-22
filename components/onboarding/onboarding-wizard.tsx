"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";

import { CatalogUpload } from "@/components/inventory/catalog-upload";
import {
  settingsCardClass,
  settingsInputClass,
} from "@/components/settings/settings-field-styles";
import { Button } from "@/components/ui/button";
import {
  INDUSTRY_OPTIONS,
  ONBOARDING_INDUSTRY_CARDS,
  type IndustrySlug,
} from "@/lib/settings/constants";
import { cn } from "@/lib/utils";

const DEFAULT_INDUSTRY: IndustrySlug = "lighting_retail";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function normalizeIndustry(value: string | null): IndustrySlug {
  if (value === null) {
    return DEFAULT_INDUSTRY;
  }
  const ok = INDUSTRY_OPTIONS.some((o) => o.value === value);
  return ok ? (value as IndustrySlug) : DEFAULT_INDUSTRY;
}

function industryDisplayLabel(slug: IndustrySlug): string {
  const card = ONBOARDING_INDUSTRY_CARDS.find((c) => c.value === slug);
  if (card !== undefined) {
    return card.label;
  }
  const opt = INDUSTRY_OPTIONS.find((o) => o.value === slug);
  return opt !== undefined ? opt.label : "Other";
}

function parseNameIndustryFromStoreBody(body: unknown): { name: string; industry: IndustrySlug } | null {
  if (!isRecord(body) || !("store" in body)) {
    return null;
  }
  const s = body.store;
  if (!isRecord(s) || typeof s.name !== "string") {
    return null;
  }
  const ind = s.industry;
  const industryStr = ind === null || typeof ind === "string" ? ind : null;
  return { name: s.name, industry: normalizeIndustry(industryStr) };
}

function parseSettingsUpdateError(body: unknown): string | null {
  if (!isRecord(body) || !("error" in body)) {
    return null;
  }
  const e = body.error;
  return typeof e === "string" ? e : null;
}

type OnboardingStep = 1 | 2 | 3 | 4;

export type OnboardingWizardProps = Readonly<{
  storeId: string;
  initialName: string;
  initialIndustry: string | null;
}>;

const slideMotion = {
  initial: { opacity: 0, x: 24 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -24 },
  transition: { duration: 0.2, ease: "easeOut" as const },
};

export function OnboardingWizard({ storeId, initialName, initialIndustry }: OnboardingWizardProps) {
  const router = useRouter();
  const [step, setStep] = useState<OnboardingStep>(1);
  const [storeName, setStoreName] = useState(initialName.trim().length > 0 ? initialName : "");
  const [industry, setIndustry] = useState<IndustrySlug>(normalizeIndustry(initialIndustry));

  const [nameError, setNameError] = useState<string | null>(null);
  const [industryError, setIndustryError] = useState<string | null>(null);
  const [savingName, setSavingName] = useState(false);
  const [savingIndustry, setSavingIndustry] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);

  const handleImportSuccess = useCallback(() => {
    setStep(4);
  }, []);

  const persistNameAndAdvance = async () => {
    const trimmed = storeName.trim();
    if (trimmed.length < 1) {
      setNameError("Enter a store name.");
      return;
    }
    setNameError(null);
    setSavingName(true);
    try {
      const res = await fetch("/api/settings/update", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const body: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        setNameError(parseSettingsUpdateError(body) ?? `Could not save (${res.status}).`);
        setSavingName(false);
        return;
      }
      const parsed = parseNameIndustryFromStoreBody(body);
      if (parsed !== null) {
        setStoreName(parsed.name);
      }
      setStep(2);
    } catch {
      setNameError("Something went wrong. Try again.");
    } finally {
      setSavingName(false);
    }
  };

  const persistIndustryAndAdvance = async () => {
    setIndustryError(null);
    setSavingIndustry(true);
    try {
      const res = await fetch("/api/settings/update", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ industry }),
      });
      const body: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        setIndustryError(parseSettingsUpdateError(body) ?? `Could not save (${res.status}).`);
        setSavingIndustry(false);
        return;
      }
      const parsed = parseNameIndustryFromStoreBody(body);
      if (parsed !== null) {
        setIndustry(parsed.industry);
      }
      setStep(3);
    } catch {
      setIndustryError("Something went wrong. Try again.");
    } finally {
      setSavingIndustry(false);
    }
  };

  const finishToDashboard = async () => {
    setFinishError(null);
    setFinishing(true);
    try {
      const res = await fetch("/api/onboarding/complete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ storeId }),
      });
      if (!res.ok) {
        const body: unknown = await res.json().catch(() => null);
        const msg =
          typeof body === "object" && body !== null && "error" in body && typeof (body as { error: unknown }).error === "string"
            ? (body as { error: string }).error
            : `Could not finish (${res.status}).`;
        setFinishError(msg);
        setFinishing(false);
        return;
      }
    } catch {
      setFinishError("Something went wrong. Try again.");
      setFinishing(false);
      return;
    }
    router.push("/");
  };

  const progressPct = (Math.min(step, 3) / 3) * 100;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-6 py-10 md:px-10">
      <header className="mb-8">
        <p className="text-[13px] font-medium uppercase tracking-[0.06em] text-[#9E9B92]">Get started</p>
        <h1 className="mt-1 text-[20px] font-medium tracking-[-0.01em] text-[#1A1915] dark:text-[#F1EFE8]">
          Set up your store
        </h1>
      </header>

      {step < 4 ? (
        <div className="mb-8">
          <p className="text-[13px] font-medium uppercase tracking-[0.06em] text-[#9E9B92]">
            Step {Math.min(step, 3)} of 3
          </p>
          <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[#E5E3DC] dark:bg-[#333331]">
            <div
              className="h-full rounded-full bg-[#2D5A3D] transition-[width] duration-300 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      ) : null}

      <div className={cn(settingsCardClass, "min-h-0 flex-1")}>
        <AnimatePresence mode="wait">
          {step === 1 ? (
            <motion.div key="step-1" {...slideMotion} className="space-y-5">
              <div>
                <h2 className="text-[16px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">Store name</h2>
                <p className="mt-2 text-[14px] font-normal leading-relaxed text-[#6B6960] dark:text-[#9E9B92]">
                  This is how your workspace is labeled in Ventori. You can change it later in Settings.
                </p>
              </div>
              <div>
                <label htmlFor="onboarding-store-name" className="sr-only">
                  Store name
                </label>
                <input
                  id="onboarding-store-name"
                  type="text"
                  value={storeName}
                  onChange={(e) => {
                    setStoreName(e.target.value);
                    setNameError(null);
                  }}
                  className={settingsInputClass}
                  placeholder="e.g. J&P Crystal Lighting"
                  autoComplete="organization"
                />
                {nameError !== null ? (
                  <p className="mt-2 text-[13px] font-normal text-[#991B1B]" role="alert">
                    {nameError}
                  </p>
                ) : null}
              </div>
              <Button
                type="button"
                className="bg-[#2D5A3D] text-white hover:bg-[#244832]"
                disabled={savingName}
                onClick={() => void persistNameAndAdvance()}
              >
                {savingName ? "Saving…" : "Continue"}
              </Button>
            </motion.div>
          ) : null}

          {step === 2 ? (
            <motion.div key="step-2" {...slideMotion} className="space-y-5">
              <div>
                <h2 className="text-[16px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">Industry</h2>
                <p className="mt-2 text-[14px] font-normal leading-relaxed text-[#6B6960] dark:text-[#9E9B92]">
                  Pick the option that best describes what you sell. We use this to tune suggestions.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {ONBOARDING_INDUSTRY_CARDS.map((card) => {
                  const selected = industry === card.value;
                  return (
                    <button
                      key={card.value}
                      type="button"
                      onClick={() => {
                        setIndustry(card.value);
                        setIndustryError(null);
                      }}
                      className={cn(
                        "rounded-[12px] border p-4 text-left transition-colors",
                        "border-[#E5E3DC] bg-[#F7F6F3] dark:border-[#333331] dark:bg-[#2A2A28]",
                        selected &&
                          "border-[#2D5A3D] bg-[#EBF2ED] ring-1 ring-[#2D5A3D] dark:bg-[#262624] dark:ring-[#2D5A3D]",
                      )}
                    >
                      <span className="text-[14px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">
                        {card.label}
                      </span>
                    </button>
                  );
                })}
              </div>
              {industryError !== null ? (
                <p className="text-[13px] font-normal text-[#991B1B]" role="alert">
                  {industryError}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  variant="outline"
                  className="border-[#E5E3DC] dark:border-[#333331]"
                  onClick={() => setStep(1)}
                >
                  Back
                </Button>
                <Button
                  type="button"
                  className="bg-[#2D5A3D] text-white hover:bg-[#244832]"
                  disabled={savingIndustry}
                  onClick={() => void persistIndustryAndAdvance()}
                >
                  {savingIndustry ? "Saving…" : "Continue"}
                </Button>
              </div>
            </motion.div>
          ) : null}

          {step === 3 ? (
            <motion.div key="step-3" {...slideMotion} className="space-y-6">
              <div>
                <h2 className="text-[16px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">Bring in your catalog</h2>
                <p className="mt-2 text-[14px] font-normal leading-relaxed text-[#6B6960] dark:text-[#9E9B92]">
                  Upload a sales export you already have (QuickBooks PDF, Excel, or CSV). Ventori reads it here in your
                  browser first, then saves products when you confirm — so you always see a preview before anything is
                  stored. If you are not ready yet, you can skip and add this from Inventory later.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                className="border-[#E5E3DC] dark:border-[#333331]"
                onClick={() => setStep(2)}
              >
                Back
              </Button>
              <CatalogUpload storeId={storeId} embedded onImportSuccess={handleImportSuccess} />
              <button
                type="button"
                className="block w-full pt-2 text-center text-[13px] font-normal text-[#9E9B92] underline-offset-4 hover:text-[#6B6960] hover:underline dark:hover:text-[#9E9B92]"
                onClick={() => setStep(4)}
              >
                Skip for now
              </button>
            </motion.div>
          ) : null}

          {step === 4 ? (
            <motion.div key="step-4" {...slideMotion} className="space-y-6">
              <div>
                <h2 className="text-[16px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">You are all set</h2>
                <p className="mt-2 text-[14px] font-normal leading-relaxed text-[#6B6960] dark:text-[#9E9B92]">
                  Here is what we saved for your workspace.
                </p>
              </div>
              <div className="rounded-[12px] border border-[#E5E3DC] bg-[#F7F6F3] p-5 dark:border-[#333331] dark:bg-[#2A2A28]">
                <p className="text-[13px] font-medium uppercase tracking-[0.06em] text-[#9E9B92]">Store</p>
                <p className="mt-1 text-[16px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">{storeName}</p>
                <p className="mt-4 text-[13px] font-medium uppercase tracking-[0.06em] text-[#9E9B92]">Industry</p>
                <p className="mt-1 text-[16px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">
                  {industryDisplayLabel(industry)}
                </p>
              </div>
              {finishError !== null ? (
                <p className="text-[13px] font-normal text-[#991B1B]" role="alert">
                  {finishError}
                </p>
              ) : null}
              <Button
                type="button"
                className="bg-[#2D5A3D] text-white hover:bg-[#244832]"
                disabled={finishing}
                onClick={() => void finishToDashboard()}
              >
                {finishing ? "Saving…" : "Go to dashboard"}
              </Button>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}
