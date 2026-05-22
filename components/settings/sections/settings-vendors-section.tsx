"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Pencil, Trash2, Truck } from "lucide-react";
import { useRouter } from "next/navigation";
import type { Dispatch, SetStateAction } from "react";
import { useCallback, useState } from "react";

import { SettingsSectionSaveToast } from "@/components/settings/settings-section-save-toast";
import { settingsInputClassWithState } from "@/components/settings/settings-field-styles";
import type { Vendor } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

type ApiErrorBody = { error?: string };

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SLIDE_TRANSITION = { duration: 0.26, ease: [0.32, 0.72, 0, 1] as const };

type FormState = {
  name: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  lead_time_days: number;
  minimum_order_value: string;
  notes: string;
};

function emptyForm(): FormState {
  return {
    name: "",
    contact_name: "",
    contact_email: "",
    contact_phone: "",
    lead_time_days: 14,
    minimum_order_value: "",
    notes: "",
  };
}

function formFromVendor(v: Vendor): FormState {
  const min =
    v.minimum_order_value !== null &&
    typeof v.minimum_order_value === "number" &&
    Number.isFinite(v.minimum_order_value)
      ? String(v.minimum_order_value)
      : "";
  return {
    name: v.name,
    contact_name: v.contact_name ?? "",
    contact_email: v.contact_email ?? "",
    contact_phone: v.contact_phone ?? "",
    lead_time_days: v.lead_time_days,
    minimum_order_value: min,
    notes: v.notes ?? "",
  };
}

function notesPreview(text: string | null, max: number): string {
  if (text === null || text.trim().length === 0) return "";
  const t = text.trim();
  return t.length <= max ? t : `${t.slice(0, max)}…`;
}

export function SettingsVendorsSection(props: { initialVendors: Vendor[] }) {
  const router = useRouter();
  const [vendors, setVendors] = useState<Vendor[]>(props.initialVendors);

  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState<FormState>(emptyForm);
  const [addError, setAddError] = useState<string | null>(null);
  const [addSubmitting, setAddSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<FormState>(emptyForm);
  const [editError, setEditError] = useState<string | null>(null);
  const [editSubmitting, setEditSubmitting] = useState(false);

  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);

  const [addSaved, setAddSaved] = useState(false);
  const [editSaved, setEditSaved] = useState(false);
  const [lastEditToastVendorId, setLastEditToastVendorId] = useState<string | null>(null);
  const [deleteSaved, setDeleteSaved] = useState(false);

  const runAddSaveToast = useCallback(() => {
    setAddSaved(true);
    window.setTimeout(() => setAddSaved(false), 2000);
  }, []);

  const runEditSaveToast = useCallback((vendorId: string) => {
    setLastEditToastVendorId(vendorId);
    setEditSaved(true);
    window.setTimeout(() => {
      setEditSaved(false);
      setLastEditToastVendorId(null);
    }, 2000);
  }, []);

  const runDeleteSaveToast = useCallback(() => {
    setDeleteSaved(true);
    window.setTimeout(() => setDeleteSaved(false), 2000);
  }, []);

  const refresh = () => {
    router.refresh();
  };

  const validatePartial = (
    form: FormState,
    opts: { requireName: boolean },
  ): string | null => {
    if (opts.requireName && form.name.trim().length === 0) {
      return "Vendor name is required.";
    }
    if (
      form.contact_email.trim().length > 0 &&
      !EMAIL_REGEX.test(form.contact_email.trim())
    ) {
      return "Enter a valid email address.";
    }
    if (form.lead_time_days < 1 || form.lead_time_days > 365) {
      return "Lead time must be between 1 and 365 days.";
    }
    if (form.notes.length > 200) return "Notes must be 200 characters or fewer.";
    return null;
  };

  const submitAdd = async () => {
    setAddError(null);
    const err = validatePartial(addForm, { requireName: true });
    if (err !== null) {
      setAddError(err);
      return;
    }
    const minRaw = addForm.minimum_order_value.trim();
    let minimum_order_value: number | null = null;
    if (minRaw.length > 0) {
      const n = Number.parseFloat(minRaw);
      if (!Number.isFinite(n) || n < 0) {
        setAddError("Minimum order must be a non-negative number.");
        return;
      }
      minimum_order_value = n;
    }
    const body = {
      name: addForm.name.trim(),
      contact_name:
        addForm.contact_name.trim().length > 0 ? addForm.contact_name.trim() : null,
      contact_email:
        addForm.contact_email.trim().length > 0 ? addForm.contact_email.trim() : null,
      contact_phone:
        addForm.contact_phone.trim().length > 0 ? addForm.contact_phone.trim() : null,
      lead_time_days: addForm.lead_time_days,
      minimum_order_value,
      notes: addForm.notes.trim().length > 0 ? addForm.notes.trim() : null,
    };

    setAddSubmitting(true);
    try {
      const res = await fetch("/api/vendors/create", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const raw: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const e =
          typeof raw === "object" && raw !== null && "error" in raw
            ? (raw as ApiErrorBody).error
            : undefined;
        setAddError(typeof e === "string" ? e : "Could not add vendor.");
        return;
      }
      if (
        typeof raw === "object" &&
        raw !== null &&
        "vendor" in raw &&
        typeof (raw as { vendor?: unknown }).vendor === "object" &&
        (raw as { vendor: Vendor | null }).vendor !== null
      ) {
        const v = (raw as { vendor: Vendor }).vendor;
        setVendors((prev) => [...prev, v].sort((a, b) => a.name.localeCompare(b.name)));
      }
      setAddForm(emptyForm());
      setAddOpen(false);
      runAddSaveToast();
      refresh();
    } catch {
      setAddError("Something went wrong.");
    } finally {
      setAddSubmitting(false);
    }
  };

  const startEdit = (v: Vendor) => {
    setEditingId(v.id);
    setEditForm(formFromVendor(v));
    setEditError(null);
    setDeleteConfirmId(null);
  };

  const submitEdit = async () => {
    if (editingId === null) return;
    const editedVendorId = editingId;
    setEditError(null);
    const err = validatePartial(editForm, { requireName: true });
    if (err !== null) {
      setEditError(err);
      return;
    }
    const minRaw = editForm.minimum_order_value.trim();
    let minimum_order_value: number | null = null;
    if (minRaw.length > 0) {
      const n = Number.parseFloat(minRaw);
      if (!Number.isFinite(n) || n < 0) {
        setEditError("Minimum order must be a non-negative number.");
        return;
      }
      minimum_order_value = n;
    }
    const body = {
      name: editForm.name.trim(),
      contact_name:
        editForm.contact_name.trim().length > 0 ? editForm.contact_name.trim() : null,
      contact_email:
        editForm.contact_email.trim().length > 0 ? editForm.contact_email.trim() : null,
      contact_phone:
        editForm.contact_phone.trim().length > 0 ? editForm.contact_phone.trim() : null,
      lead_time_days: editForm.lead_time_days,
      minimum_order_value,
      notes: editForm.notes.trim().length > 0 ? editForm.notes.trim() : null,
    };

    setEditSubmitting(true);
    try {
      const res = await fetch(`/api/vendors/update/${editingId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const raw: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const e =
          typeof raw === "object" && raw !== null && "error" in raw
            ? (raw as ApiErrorBody).error
            : undefined;
        setEditError(typeof e === "string" ? e : "Could not save vendor.");
        return;
      }
      if (
        typeof raw === "object" &&
        raw !== null &&
        "vendor" in raw &&
        typeof (raw as { vendor?: unknown }).vendor === "object" &&
        (raw as { vendor: Vendor | null }).vendor !== null
      ) {
        const updated = (raw as { vendor: Vendor }).vendor;
        setVendors((prev) =>
          [...prev.filter((x) => x.id !== updated.id), updated].sort((a, b) =>
            a.name.localeCompare(b.name),
          ),
        );
      }
      setEditingId(null);
      runEditSaveToast(editedVendorId);
      refresh();
    } catch {
      setEditError("Something went wrong.");
    } finally {
      setEditSubmitting(false);
    }
  };

  const confirmDelete = async (id: string) => {
    setDeleteSubmitting(true);
    try {
      const res = await fetch(`/api/vendors/delete/${id}`, { method: "DELETE" });
      const raw: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const e =
          typeof raw === "object" && raw !== null && "error" in raw
            ? (raw as ApiErrorBody).error
            : undefined;
        setDeleteConfirmId(null);
        alert(typeof e === "string" ? e : "Could not delete vendor.");
        return;
      }
      setVendors((prev) => prev.filter((x) => x.id !== id));
      if (editingId === id) setEditingId(null);
      setDeleteConfirmId(null);
      runDeleteSaveToast();
      refresh();
    } catch {
      setDeleteConfirmId(null);
      alert("Something went wrong.");
    } finally {
      setDeleteSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 pb-10">
      <section className="flex flex-col gap-2">
        <h1 className="text-[20px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">Vendors</h1>
        <p className="text-[14px] text-[#6B6960] dark:text-[#9E9B92]">
          Add your suppliers to get accurate per-vendor reorder calculations.
        </p>
        <p className="text-[13px] text-[#9E9B92]">
          Each vendor&apos;s lead time is used to calculate when to reorder products. More
          accurate than using one default lead time for everything.
        </p>
        <button
          type="button"
          onClick={() => {
            setAddOpen((v) => !v);
            setEditingId(null);
            setDeleteConfirmId(null);
            setAddForm(emptyForm());
            setAddError(null);
          }}
          className="mt-3 h-9 w-fit rounded-[8px] border border-[#E5E3DC] bg-white px-4 text-[13px] font-medium text-[#1A1915] transition-colors hover:bg-[#F7F6F3] dark:border-[#333331] dark:bg-[#262624] dark:text-[#F1EFE8]"
        >
          {addOpen ? "Close" : "Add vendor"}
        </button>
      </section>

      {addSaved || deleteSaved ? (
        <div className="flex flex-col items-end gap-1 py-1">
          {addSaved ? (
            <div className="flex justify-end">
              <SettingsSectionSaveToast show={addSaved} />
            </div>
          ) : null}
          {deleteSaved ? (
            <div className="flex justify-end">
              <SettingsSectionSaveToast show={deleteSaved} />
            </div>
          ) : null}
        </div>
      ) : null}

      <AnimatePresence initial={false}>
        {addOpen ? (
          <motion.div
            key="add-vendor"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={SLIDE_TRANSITION}
            className="overflow-hidden"
          >
            <VendorFormFields
              form={addForm}
              setForm={setAddForm}
              error={addError}
              submitting={addSubmitting}
              onSubmit={() => void submitAdd()}
              onCancel={() => {
                setAddOpen(false);
                setAddForm(emptyForm());
                setAddError(null);
              }}
              submitLabel="Save"
              mode="add"
            />
          </motion.div>
        ) : null}
      </AnimatePresence>

      {vendors.length === 0 && !addOpen ? (
        <div className="flex flex-col items-center justify-center py-14 text-center">
          <Truck className="mb-4 size-12 text-[#9E9B92]" strokeWidth={1.25} aria-hidden />
          <p className="text-[15px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">
            No vendors added yet
          </p>
          <p className="mt-2 max-w-[360px] text-[14px] text-[#6B6960] dark:text-[#9E9B92]">
            Add your suppliers to unlock accurate per-vendor reorder recommendations.
          </p>
          <button
            type="button"
            onClick={() => {
              setAddOpen(true);
              setAddForm(emptyForm());
            }}
            className="mt-6 h-9 rounded-[8px] bg-[#2D5A3D] px-4 text-[13px] font-medium text-white hover:bg-[#244832]"
          >
            Add vendor
          </button>
        </div>
      ) : (
        <ul className="space-y-4">
          {vendors.map((v, index) => {
            const minLabel =
              v.minimum_order_value !== null &&
              typeof v.minimum_order_value === "number" &&
              Number.isFinite(v.minimum_order_value)
                ? `$${v.minimum_order_value.toLocaleString(undefined, {
                    minimumFractionDigits: 0,
                    maximumFractionDigits: 2,
                  })}`
                : null;

            const preview = notesPreview(v.notes, 60);

            return (
              <motion.li
                key={v.id}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.04, duration: 0.2, ease: "easeOut" }}
              >
                <div className="rounded-[12px] border border-[#E5E3DC] bg-white p-4 dark:border-[#333331] dark:bg-[#262624]">
                  <div className="flex flex-wrap justify-between gap-4">
                    <div className="min-w-0 flex-1 space-y-2">
                      <p className="text-[15px] font-medium text-[#1A1915] dark:text-[#F1EFE8]">
                        {v.name}
                      </p>
                      {v.contact_name ? (
                        <p className="text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
                          {v.contact_name}
                        </p>
                      ) : null}
                      {v.contact_email ? (
                        <a
                          href={`mailto:${v.contact_email}`}
                          className="block text-[13px] text-[#6B6960] underline-offset-2 hover:underline dark:text-[#9E9B92]"
                        >
                          {v.contact_email}
                        </a>
                      ) : null}
                      {v.contact_phone ? (
                        <p className="text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
                          {v.contact_phone}
                        </p>
                      ) : null}
                      <div className="flex flex-wrap gap-2 pt-1">
                        <span className="inline-flex rounded-full bg-[#EBF2ED] px-2 py-0.5 text-[12px] text-[#2D5A3D] dark:bg-[#1A3028] dark:text-[#6EBF9A]">
                          {v.lead_time_days} day lead time
                        </span>
                        {minLabel ? (
                          <span className="inline-flex rounded-full bg-[#F1EFE8] px-2 py-0.5 text-[12px] text-[#6B6960] dark:bg-[#2A2A28] dark:text-[#9E9B92]">
                            Min. order {minLabel}
                          </span>
                        ) : null}
                      </div>
                      {preview ? (
                        <p className="line-clamp-2 max-w-xl text-[12px] italic text-[#9E9B92]">
                          {preview}
                        </p>
                      ) : null}

                      {deleteConfirmId === v.id ? (
                        <div className="mt-3 rounded-[8px] border border-[#E5E3DC] bg-[#FAFAF8] px-3 py-2 text-[13px] text-[#1A1915] dark:border-[#333331] dark:bg-[#2A2A28] dark:text-[#F1EFE8]">
                          <p>
                            Remove {v.name}? This cannot be undone.
                          </p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => void confirmDelete(v.id)}
                              disabled={deleteSubmitting}
                              className="h-8 rounded-[8px] border border-[#991B1B] px-3 text-[12px] font-medium text-[#991B1B]"
                            >
                              Yes
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(null)}
                              className="h-8 rounded-[8px] border border-[#E5E3DC] bg-white px-3 text-[12px] font-medium text-[#1A1915] hover:bg-[#F7F6F3] dark:border-[#333331] dark:bg-[#262624] dark:text-[#F1EFE8] dark:hover:bg-[#2A2A28]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 gap-2 self-start">
                      <button
                        type="button"
                        onClick={() => startEdit(v)}
                        className="inline-flex size-9 items-center justify-center rounded-[8px] border border-[#E5E3DC] bg-white text-[#6B6960] hover:bg-[#F7F6F3] dark:border-[#333331] dark:bg-[#2A2A28] dark:text-[#9E9B92] dark:hover:bg-[#333331]"
                        aria-label={`Edit ${v.name}`}
                      >
                        <Pencil className="size-4" aria-hidden />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setDeleteConfirmId((cur) =>
                            cur === v.id ? null : v.id,
                          );
                        }}
                        className="inline-flex size-9 items-center justify-center rounded-[8px] border border-[#F1C8C8] bg-white text-[#B7504A] hover:bg-red-50 dark:border-[#5c2a2a] dark:bg-[#2A2A28]"
                        aria-label={`Delete ${v.name}`}
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </div>
                  </div>
                  <AnimatePresence initial={false}>
                    {editingId === v.id ? (
                      <motion.div
                        key="edit-panel"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={SLIDE_TRANSITION}
                        className="overflow-hidden"
                      >
                        <div className="mt-4 border-t border-[#E5E3DC] pt-4 dark:border-[#333331]">
                          <VendorFormFields
                            form={editForm}
                            setForm={setEditForm}
                            error={editError}
                            submitting={editSubmitting}
                            onSubmit={() => void submitEdit()}
                            onCancel={() => {
                              setEditingId(null);
                              setEditError(null);
                            }}
                            submitLabel="Save"
                            mode="edit"
                          />
                        </div>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                  {lastEditToastVendorId === v.id ? (
                    <div className="mt-3 flex justify-end border-t border-[#E5E3DC] pt-3 dark:border-[#333331]">
                      <SettingsSectionSaveToast show={editSaved} />
                    </div>
                  ) : null}
                </div>
              </motion.li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function VendorFormFields(props: {
  form: FormState;
  setForm: Dispatch<SetStateAction<FormState>>;
  error: string | null;
  submitting: boolean;
  onSubmit: () => void;
  onCancel: () => void;
  submitLabel: string;
  mode: "add" | "edit";
}) {
  return (
    <div className="mb-6 rounded-[12px] border border-[#E5E3DC] bg-[#FAFAF8] p-4 dark:border-[#333331] dark:bg-[#262624]/80">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2 flex flex-col gap-1">
          <label className="text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
            Vendor name<span className="text-[#B7504A]">*</span>
          </label>
          <input
            value={props.form.name}
            onChange={(e) =>
              props.setForm((p) => ({ ...p, name: e.target.value }))
            }
            className={settingsInputClassWithState(false)}
            disabled={props.submitting}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[13px] text-[#6B6960] dark:text-[#9E9B92]">Contact name</label>
          <input
            value={props.form.contact_name}
            onChange={(e) =>
              props.setForm((p) => ({ ...p, contact_name: e.target.value }))
            }
            className={settingsInputClassWithState(false)}
            disabled={props.submitting}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[13px] text-[#6B6960] dark:text-[#9E9B92]">Contact email</label>
          <input
            type="email"
            value={props.form.contact_email}
            onChange={(e) =>
              props.setForm((p) => ({ ...p, contact_email: e.target.value }))
            }
            className={settingsInputClassWithState(false)}
            disabled={props.submitting}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[13px] text-[#6B6960] dark:text-[#9E9B92]">Contact phone</label>
          <input
            value={props.form.contact_phone}
            onChange={(e) =>
              props.setForm((p) => ({ ...p, contact_phone: e.target.value }))
            }
            className={settingsInputClassWithState(false)}
            disabled={props.submitting}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
            Lead time in days<span className="text-[#B7504A]">*</span>
          </label>
          <input
            type="number"
            min={1}
            max={365}
            value={props.form.lead_time_days}
            onChange={(e) =>
              props.setForm((p) => ({
                ...p,
                lead_time_days: Number.parseInt(e.target.value, 10) || 1,
              }))
            }
            className={settingsInputClassWithState(false)}
            disabled={props.submitting}
          />
          <p className="text-[12px] text-[#9E9B92]">
            How many days from order to delivery for this vendor
          </p>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
            Minimum order value
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
              $
            </span>
            <input
              value={props.form.minimum_order_value}
              onChange={(e) =>
                props.setForm((p) => ({
                  ...p,
                  minimum_order_value: e.target.value,
                }))
              }
              className={cn(settingsInputClassWithState(false), "pl-7")}
              disabled={props.submitting}
              placeholder=""
            />
          </div>
          <p className="text-[12px] text-[#9E9B92]">Minimum order amount required by this vendor</p>
        </div>
        <div className="sm:col-span-2 flex flex-col gap-1">
          <label className="text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
            Notes (max 200 chars)
          </label>
          <textarea
            value={props.form.notes}
            onChange={(e) =>
              props.setForm((p) => ({
                ...p,
                notes: e.target.value.slice(0, 200),
              }))
            }
            rows={3}
            className={cn(settingsInputClassWithState(false), "resize-y py-2")}
            disabled={props.submitting}
          />
          <p className="text-[12px] text-[#9E9B92]">
            {props.form.notes.length}/200
          </p>
        </div>
      </div>

      {props.error !== null ? (
        <p className="mt-3 text-[13px] text-[#B7504A]" role="alert">
          {props.error}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => props.onSubmit()}
          disabled={props.submitting}
          className="h-9 rounded-[8px] bg-[#2D5A3D] px-4 text-[13px] font-medium text-white hover:bg-[#244832]"
        >
          {props.submitting ? "Saving…" : props.submitLabel}
        </button>
        <button
          type="button"
          onClick={() => props.onCancel()}
          disabled={props.submitting}
          className="h-9 rounded-[8px] border border-[#E5E3DC] bg-white px-4 text-[13px] font-medium text-[#1A1915] hover:bg-[#F7F6F3] dark:border-[#333331] dark:bg-[#262624] dark:text-[#F1EFE8] dark:hover:bg-[#2A2A28]"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
