"use client";

import { useState } from "react";
import AddressAutocomplete, { type ResolvedAddress } from "@/components/ui/AddressAutocomplete";
import type { CustomerInfo } from "@/types";
import { btnPrimary, inputBase } from "@/components/packages/styles";
import { IconLock, IconSpinner } from "@/components/packages/icons";

interface ContactFormProps {
  onSubmit: (info: CustomerInfo) => void;
  isSubmitting: boolean;
  disabled?: boolean;
  disabledReason?: string | null;
  /** Whether a delivery address (with coords) is required before submitting. */
  addressRequired?: boolean;
  /** Fired when the user picks an address suggestion — carries coords. */
  onAddressResolved?: (resolved: ResolvedAddress) => void;
  /** Fired when the address text is edited after resolving (coords stale). */
  onAddressCleared?: () => void;
  /**
   * Prefill from the signed-in account, so a returning customer only has to
   * pick an address — part of keeping /packages → paid within five taps.
   */
  initial?: Partial<CustomerInfo>;
  /** e.g. "Pay ₦52,000 securely". */
  submitLabel?: string;
}

const labelClass = "mb-1.5 block text-sm font-medium text-forest dark:text-ivory";
const errorClass = "mt-1.5 text-xs text-red-700 dark:text-red-300";

export default function ContactForm({
  onSubmit,
  isSubmitting,
  disabled = false,
  disabledReason = null,
  addressRequired = false,
  onAddressResolved,
  onAddressCleared,
  initial,
  submitLabel = "Continue to secure payment",
}: ContactFormProps) {
  const [form, setForm] = useState<CustomerInfo>({
    fullName: initial?.fullName ?? "",
    email: initial?.email ?? "",
    phone: initial?.phone ?? "",
    address: "",
    message: "",
  });
  const [addressResolved, setAddressResolved] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof CustomerInfo, string>>>({});

  // The account's details can arrive after first render (the profile loads in
  // the background). Fill only the fields that are still blank, so nothing the
  // customer has already typed is ever overwritten. Derived during render, not
  // in an effect, per React's guidance for adjusting state to new props.
  const initialKey = `${initial?.fullName ?? ""}|${initial?.email ?? ""}|${initial?.phone ?? ""}`;
  const [seenInitial, setSeenInitial] = useState(initialKey);
  if (seenInitial !== initialKey) {
    setSeenInitial(initialKey);
    setForm((f) => ({
      ...f,
      fullName: f.fullName || initial?.fullName || "",
      email: f.email || initial?.email || "",
      phone: f.phone || initial?.phone || "",
    }));
  }

  const validate = (): boolean => {
    const next: Partial<Record<keyof CustomerInfo, string>> = {};
    if (!form.fullName.trim()) next.fullName = "Please enter your full name";
    if (!form.email.trim()) next.email = "Please enter your email";
    else if (!/\S+@\S+\.\S+/.test(form.email)) next.email = "That email doesn't look right";
    if (!form.phone.trim()) next.phone = "Please enter a phone number the rider can call";
    if (addressRequired) {
      if (!form.address?.trim()) next.address = "Please enter your delivery address";
      else if (!addressResolved)
        next.address = "Pick your address from the suggestions so we can work out delivery";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const update = (field: keyof CustomerInfo, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (validate()) onSubmit(form);
      }}
      className="space-y-5 rounded-xl bg-ivory-50 p-5 shadow-soft ring-1 ring-forest/[0.06] dark:bg-forest-900 dark:ring-white/[0.06] dark:shadow-none sm:p-7"
    >
      <div>
        <h2 className="font-display text-2xl text-forest dark:text-ivory">Delivery details</h2>
        <p className="mt-1 text-sm text-ink-muted dark:text-ivory/60">
          Where should we bring your box? We deliver across Abuja.
        </p>
      </div>

      <div>
        <label htmlFor="fullName" className={labelClass}>
          Full name
        </label>
        <input
          id="fullName"
          autoComplete="name"
          value={form.fullName}
          onChange={(e) => update("fullName", e.target.value)}
          className={inputBase}
          aria-invalid={Boolean(errors.fullName)}
        />
        {errors.fullName && <p className={errorClass}>{errors.fullName}</p>}
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="email" className={labelClass}>
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            value={form.email}
            onChange={(e) => update("email", e.target.value)}
            className={inputBase}
            aria-invalid={Boolean(errors.email)}
          />
          {errors.email && <p className={errorClass}>{errors.email}</p>}
        </div>
        <div>
          <label htmlFor="phone" className={labelClass}>
            Phone
          </label>
          <input
            id="phone"
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            placeholder="0803 000 0000"
            value={form.phone}
            onChange={(e) => update("phone", e.target.value)}
            className={inputBase}
            aria-invalid={Boolean(errors.phone)}
          />
          {errors.phone && <p className={errorClass}>{errors.phone}</p>}
        </div>
      </div>

      <AddressAutocomplete
        id="address"
        label={addressRequired ? "Delivery address" : "Address (optional)"}
        placeholder="Start typing your street, estate or area…"
        value={form.address || ""}
        resolved={addressResolved}
        error={errors.address}
        inputClassName="min-h-[44px] rounded-lg border-forest/15 bg-white text-ink focus:border-forest/40 focus:ring-gold/40 dark:border-ivory/15 dark:bg-forest-900 dark:text-ivory"
        onChange={(value) => update("address", value)}
        onClearResolved={() => {
          if (addressResolved) {
            setAddressResolved(false);
            onAddressCleared?.();
          }
        }}
        onResolve={(r) => {
          setForm((prev) => ({ ...prev, address: r.address }));
          setAddressResolved(true);
          if (errors.address) setErrors((prev) => ({ ...prev, address: undefined }));
          onAddressResolved?.(r);
        }}
      />

      <div>
        <label htmlFor="message" className={labelClass}>
          Delivery note <span className="font-normal text-ink-muted dark:text-ivory/50">(optional)</span>
        </label>
        <textarea
          id="message"
          rows={2}
          placeholder="Gate code, landmark, best time to call…"
          value={form.message || ""}
          onChange={(e) => update("message", e.target.value)}
          className={`${inputBase} resize-none py-2.5 leading-relaxed`}
        />
      </div>

      {disabled && disabledReason && (
        <p
          role="status"
          className="rounded-lg bg-gold-50 px-4 py-3 text-sm text-gold-900 ring-1 ring-gold/30 dark:bg-gold-900/20 dark:text-gold-100"
        >
          {disabledReason}
        </p>
      )}

      <button
        type="submit"
        disabled={isSubmitting || disabled}
        className={`${btnPrimary} w-full min-h-[54px] text-base`}
      >
        {isSubmitting ? (
          <>
            <IconSpinner className="h-4 w-4" /> Taking you to payment…
          </>
        ) : (
          <>
            <IconLock className="h-4 w-4" /> {submitLabel}
          </>
        )}
      </button>
      <p className="text-center text-xs text-ink-muted dark:text-ivory/50">
        Card, bank transfer or USSD on Flutterwave&apos;s secure page. You&apos;ll come straight back here.
      </p>
    </form>
  );
}
