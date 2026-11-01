"use client";

import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useRouter } from "next/navigation";
import { formatPrice, haversineKm } from "@/lib/utils";
import type { Delivery } from "@/types";
import { CourierMarketRuns } from "@/components/courier/CourierMarketRuns";

type Tab = "available" | "market_runs" | "active" | "earnings" | "profile";

const STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  assigned: "Assigned to you",
  picking_up: "Picking up from customer",
  at_shop: "At the shop",
  returning: "Returning to customer",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

const STATUS_ACTIONS: Record<string, { label: string; next: string }> = {
  assigned: { label: "Confirm Pickup from Customer", next: "picking_up" },
  picking_up: { label: "Arrived at Shop", next: "at_shop" },
  at_shop: { label: "Collected from Shop — On My Way Back", next: "returning" },
  returning: { label: "Delivered to Customer", next: "delivered" },
};

export default function CourierDashboardPage() {
  const router = useRouter();
  const { user, profile, isLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>("available");
  const [availableJobs, setAvailableJobs] = useState<Delivery[]>([]);
  const [activeJobs, setActiveJobs] = useState<Delivery[]>([]);
  const [completedJobs, setCompletedJobs] = useState<Delivery[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [availability, setAvailability] = useState(false);

  useEffect(() => {
    if (!isLoading && (!user || !["courier", "admin"].includes(profile?.role ?? ""))) {
      router.push("/become-courier");
    }
  }, [user, profile, isLoading, router]);

  const loadJobs = useCallback(async () => {
    setLoadingJobs(true);
    try {
      const [availRes, activeRes, completedRes] = await Promise.all([
        fetch("/api/deliveries/available"),
        fetch("/api/deliveries?status=assigned,picking_up,at_shop,returning"),
        fetch("/api/deliveries?status=delivered"),
      ]);

      const [availData, activeData, completedData] = await Promise.all([
        availRes.json(),
        activeRes.json(),
        completedRes.json(),
      ]);

      if (availData.success) setAvailableJobs(availData.data);
      if (activeData.success) setActiveJobs(activeData.data);
      if (completedData.success) setCompletedJobs(completedData.data);
    } catch {
      toast.error("Failed to load jobs");
    } finally {
      setLoadingJobs(false);
    }
  }, []);

  useEffect(() => {
    if (user) loadJobs();
  }, [user, loadJobs]);

  const acceptJob = async (jobId: string) => {
    setActionLoading(jobId);
    try {
      const res = await fetch(`/api/deliveries/${jobId}`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to accept job");
        return;
      }
      toast.success("Job accepted! Get ready to pick up.");
      await loadJobs();
    } catch {
      toast.error("Network error");
    } finally {
      setActionLoading(null);
    }
  };

  const updateStatus = async (jobId: string, nextStatus: string) => {
    setActionLoading(jobId);
    try {
      const res = await fetch(`/api/deliveries/${jobId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to update status");
        return;
      }
      toast.success("Status updated!");
      await loadJobs();
    } catch {
      toast.error("Network error");
    } finally {
      setActionLoading(null);
    }
  };

  const totalEarnings = completedJobs.reduce(
    (sum, j) => sum + (j.courier_fee || 0),
    0
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-500" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-black text-gray-900 dark:text-white tracking-tight">
            Courier Dashboard
          </h1>
          <p className="text-gray-500 dark:text-gray-400 text-sm">
            Welcome back, {profile?.full_name ?? "Courier"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-500 dark:text-gray-400">Available</span>
          <button
            onClick={() => setAvailability(!availability)}
            className={`relative w-11 h-6 rounded-full transition-colors ${
              availability ? "bg-green-500" : "bg-gray-300 dark:bg-gray-600"
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                availability ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>
      </div>

      {/* Stats bar */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-4 text-center">
          <p className="text-2xl font-black text-gray-900 dark:text-white">{availableJobs.length}</p>
          <p className="text-xs text-gray-500 dark:text-gray-400">Available Jobs</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-4 text-center">
          <p className="text-2xl font-black text-gray-900 dark:text-white">{activeJobs.length}</p>
          <p className="text-xs text-gray-500 dark:text-gray-400">Active Jobs</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-4 text-center">
          <p className="text-2xl font-black text-green-600 dark:text-green-400">{formatPrice(totalEarnings)}</p>
          <p className="text-xs text-gray-500 dark:text-gray-400">Total Earned</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-100 dark:bg-gray-800 rounded-xl p-1 mb-6 overflow-x-auto">
        {(
          [
            { id: "available", label: "Available" },
            { id: "market_runs", label: "🛒 Market Runs" },
            { id: "active", label: "Active" },
            { id: "earnings", label: "Earnings" },
            { id: "profile", label: "Profile" },
          ] as { id: Tab; label: string }[]
        ).map(({ id, label }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className={`flex-1 py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
              activeTab === id
                ? "bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm"
                : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {loadingJobs ? (
        <div className="flex items-center justify-center py-16">
          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-green-500" />
        </div>
      ) : (
        <>
          {/* Market Runs (Foodstuff Shopping) */}
          {activeTab === "market_runs" && (
            <CourierMarketRuns
              courierId={user?.id}
              courierName={profile?.full_name}
              courierPhone={profile?.phone}
            />
          )}

          {/* Available jobs */}
          {activeTab === "available" && (
            <div className="space-y-4">
              {availableJobs.length === 0 ? (
                <div className="text-center py-16">
                  <span className="text-4xl mb-4 block">🛵</span>
                  <p className="text-gray-500 dark:text-gray-400">No jobs available right now.</p>
                  <p className="text-sm text-gray-400 mt-1">Check back soon!</p>
                </div>
              ) : (
                availableJobs.map((job) => (
                  <JobCard
                    key={job.id}
                    job={job}
                    actionLoading={actionLoading}
                    primaryAction={{ label: "Accept Job", onClick: () => acceptJob(job.id) }}
                  />
                ))
              )}
            </div>
          )}

          {/* Active jobs */}
          {activeTab === "active" && (
            <div className="space-y-4">
              {activeJobs.length === 0 ? (
                <div className="text-center py-16">
                  <span className="text-4xl mb-4 block">✅</span>
                  <p className="text-gray-500 dark:text-gray-400">No active deliveries.</p>
                </div>
              ) : (
                activeJobs.map((job) => {
                  const action = STATUS_ACTIONS[job.status];
                  return (
                    <JobCard
                      key={job.id}
                      job={job}
                      actionLoading={actionLoading}
                      showStatus
                      primaryAction={
                        action
                          ? { label: action.label, onClick: () => updateStatus(job.id, action.next) }
                          : undefined
                      }
                    />
                  );
                })
              )}
            </div>
          )}

          {/* Earnings */}
          {activeTab === "earnings" && (
            <div>
              <div className="bg-green-500 rounded-2xl p-6 text-white mb-6">
                <p className="text-sm opacity-80 mb-1">Total Earnings</p>
                <p className="text-4xl font-black">{formatPrice(totalEarnings)}</p>
                <p className="text-sm opacity-80 mt-1">{completedJobs.length} completed deliveries</p>
              </div>

              <h3 className="font-bold text-gray-900 dark:text-white mb-3">Completed Deliveries</h3>
              {completedJobs.length === 0 ? (
                <p className="text-gray-500 dark:text-gray-400 text-center py-8">
                  No completed deliveries yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {completedJobs.map((job) => (
                    <div
                      key={job.id}
                      className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 flex justify-between items-center"
                    >
                      <div>
                        <p className="text-sm font-semibold text-gray-900 dark:text-white">
                          Job #{job.id.slice(0, 8).toUpperCase()}
                        </p>
                        <p className="text-xs text-gray-400">
                          {new Date(job.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      <p className="font-bold text-green-600 dark:text-green-400">
                        +{formatPrice(job.courier_fee)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Profile tab */}
          {activeTab === "profile" && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-6">
                <h3 className="font-bold text-gray-900 dark:text-white mb-4">Your Profile</h3>
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-500 dark:text-gray-400">Name</span>
                    <span className="font-medium text-gray-900 dark:text-white">{profile?.full_name ?? "—"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500 dark:text-gray-400">Phone</span>
                    <span className="font-medium text-gray-900 dark:text-white">{profile?.phone ?? "—"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500 dark:text-gray-400">Completed Jobs</span>
                    <span className="font-medium text-gray-900 dark:text-white">{completedJobs.length}</span>
                  </div>
                </div>
              </div>

              <CourierPayoutCard />
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ─── JobCard sub-component ────────────────────────────────────────────────────

interface JobCardProps {
  job: Delivery;
  actionLoading: string | null;
  showStatus?: boolean;
  primaryAction?: { label: string; onClick: () => void };
}

function JobCard({ job, actionLoading, showStatus, primaryAction }: JobCardProps) {
  const shopAddr = job.shop_address;
  const customerAddr = job.delivery_address ?? job.pickup_address;

  const sLat = shopAddr?.lat;
  const sLng = shopAddr?.lng;
  const cLat = customerAddr?.lat;
  const cLng = customerAddr?.lng;

  // Distance between the seller and the customer — what the courier actually
  // travels for this job.
  const distanceKm =
    sLat != null && sLng != null && cLat != null && cLng != null
      ? haversineKm(sLat, sLng, cLat, cLng)
      : null;

  // Prefer turn-by-turn directions when we have both ends; otherwise drop a pin.
  const navUrl =
    cLat != null && cLng != null
      ? sLat != null && sLng != null
        ? `https://www.google.com/maps/dir/?api=1&origin=${sLat},${sLng}&destination=${cLat},${cLng}`
        : `https://www.google.com/maps/dir/?api=1&destination=${cLat},${cLng}`
      : customerAddr?.address
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            customerAddr.address
          )}`
        : null;

  const customerName = customerAddr?.name;
  const customerPhone = customerAddr?.phone;

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5">
      <div className="flex justify-between items-start mb-3">
        <div>
          <p className="font-semibold text-gray-900 dark:text-white text-sm">
            Job #{job.id.slice(0, 8).toUpperCase()}
          </p>
          {showStatus && (
            <span className="inline-block mt-1 text-xs bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 px-2 py-0.5 rounded-full font-medium">
              {STATUS_LABELS[job.status] ?? job.status}
            </span>
          )}
        </div>
        <p className="font-bold text-green-600 dark:text-green-400">
          {formatPrice(job.courier_fee)}
        </p>
      </div>

      {job.items_description && (
        <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">{job.items_description}</p>
      )}

      <div className="space-y-2 text-xs text-gray-500 dark:text-gray-400 mb-4">
        <div className="flex gap-2">
          <span className="text-green-500">📍 Pickup:</span>
          <span>{job.pickup_address?.address ?? "—"}</span>
        </div>
        <div className="flex gap-2">
          <span className="text-blue-500">🏪 Shop:</span>
          <span>{shopAddr?.address ?? "—"}</span>
        </div>
        <div className="flex gap-2">
          <span className="text-purple-500">🏠 Return to:</span>
          <span>{job.delivery_address?.address ?? "—"}</span>
        </div>
      </div>

      {(distanceKm != null || navUrl) && (
        <div className="flex flex-wrap items-center gap-2 mb-4">
          {distanceKm != null && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-400 px-2.5 py-1 rounded-full">
              <span className="material-symbols-outlined text-sm">distance</span>
              {distanceKm.toFixed(1)} km seller → customer
            </span>
          )}
          {navUrl && (
            <a
              href={navUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 px-2.5 py-1 rounded-full hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors"
            >
              <span className="material-symbols-outlined text-sm">navigation</span>
              Navigate
            </a>
          )}
        </div>
      )}

      {(customerName || customerPhone) && (
        <div className="flex items-center justify-between gap-2 text-xs mb-4 rounded-lg bg-gray-50 dark:bg-gray-700/40 px-3 py-2">
          <div className="min-w-0">
            <p className="font-semibold text-gray-700 dark:text-gray-200 truncate">
              {customerName ?? "Customer"}
            </p>
            {customerPhone && (
              <p className="text-gray-500 dark:text-gray-400 truncate">{customerPhone}</p>
            )}
          </div>
          {customerPhone && (
            <a
              href={`tel:${customerPhone}`}
              className="inline-flex items-center gap-1 shrink-0 font-semibold text-green-700 dark:text-green-400 hover:underline"
            >
              <span className="material-symbols-outlined text-base">call</span>
              Call
            </a>
          )}
        </div>
      )}

      {job.special_instructions && (
        <div className="bg-yellow-50 dark:bg-yellow-900/20 text-yellow-700 dark:text-yellow-400 text-xs rounded-lg px-3 py-2 mb-4">
          Note: {job.special_instructions}
        </div>
      )}

      {primaryAction && (
        <button
          onClick={primaryAction.onClick}
          disabled={actionLoading === job.id}
          className="w-full bg-green-500 hover:bg-green-600 text-white font-semibold py-2.5 rounded-xl text-sm transition-colors disabled:opacity-50"
        >
          {actionLoading === job.id ? "Processing..." : primaryAction.label}
        </button>
      )}
    </div>
  );
}

// ─── CourierPayoutCard sub-component ──────────────────────────────────────────

interface CourierBank {
  code: string;
  name: string;
}

interface CourierPayout {
  bank_name: string | null;
  bank_code: string | null;
  account_number: string | null;
  account_name: string | null;
  flutterwave_payout_verified_at: string | null;
}

function CourierPayoutCard() {
  const [banks, setBanks] = useState<CourierBank[]>([]);
  const [existing, setExisting] = useState<CourierPayout | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [resolving, setResolving] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [banksRes, payoutRes] = await Promise.all([
          fetch("/api/banks"),
          fetch("/api/courier/payout"),
        ]);

        const banksJson = await banksRes.json();
        if (banksRes.ok && banksJson.success && Array.isArray(banksJson.data) && !cancelled) {
          setBanks(
            (banksJson.data as CourierBank[])
              .map((b) => ({ code: b.code, name: b.name }))
              .sort((a, b) => a.name.localeCompare(b.name))
          );
        }

        const payoutJson = await payoutRes.json();
        if (payoutRes.ok && payoutJson.success && payoutJson.data && !cancelled) {
          const data = payoutJson.data as CourierPayout;
          setExisting(data);
          if (
            !data.bank_code ||
            !data.account_number ||
            !data.account_name ||
            !data.flutterwave_payout_verified_at
          ) {
            setEditMode(true);
          }
        } else if (!cancelled) {
          setEditMode(true);
        }
      } catch {
        if (!cancelled) toast.error("Failed to load payout details");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const resolveAccount = async () => {
    if (!bankCode || !/^\d{10}$/.test(accountNumber)) {
      setAccountName("");
      return;
    }
    setResolving(true);
    setAccountName("");
    try {
      const res = await fetch("/api/banks/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountNumber, bankCode }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(typeof json.error === "string" ? json.error : "Could not verify account");
        return;
      }
      setAccountName(json.data.account_name);
    } catch {
      toast.error("Network error verifying account");
    } finally {
      setResolving(false);
    }
  };

  const handleSave = async () => {
    if (!bankCode || !accountNumber || !accountName) {
      toast.error("Select a bank and verify your account number first");
      return;
    }
    const bank = banks.find((b) => b.code === bankCode);
    setSaving(true);
    try {
      const res = await fetch("/api/courier/payout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bankCode,
          bankName: bank?.name ?? "",
          accountNumber,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        const msg =
          typeof json.error === "string" ? json.error : "Failed to save payout details";
        throw new Error(msg);
      }
      toast.success("Payout account saved");
      setExisting(json.data as CourierPayout);
      setEditMode(false);
      setBankCode("");
      setAccountNumber("");
      setAccountName("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save payout details");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-6 text-sm text-gray-500 dark:text-gray-400">
        Loading payout details...
      </div>
    );
  }

  const hasExisting = Boolean(
    existing?.bank_code && existing.account_number && existing.account_name
      && existing.flutterwave_payout_verified_at
  );

  return (
    <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-6">
      <div className="flex items-start justify-between mb-4">
        <div>
          <h3 className="font-bold text-gray-900 dark:text-white">Payout Account</h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            Where Green Pack settles your delivery earnings
          </p>
        </div>
        {hasExisting && !editMode && (
          <button
            onClick={() => setEditMode(true)}
            className="text-xs font-semibold text-green-600 dark:text-green-400 hover:underline"
          >
            Update
          </button>
        )}
      </div>

      {hasExisting && !editMode ? (
        <div className="space-y-3 text-sm">
          <div className="flex justify-between">
            <span className="text-gray-500 dark:text-gray-400">Bank</span>
            <span className="font-medium text-gray-900 dark:text-white">
              {existing?.bank_name ?? "—"}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500 dark:text-gray-400">Account Number</span>
            <span className="font-medium text-gray-900 dark:text-white">
              {existing?.account_number ?? "—"}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500 dark:text-gray-400">Account Name</span>
            <span className="font-medium text-gray-900 dark:text-white">
              {existing?.account_name ?? "—"}
            </span>
          </div>
          <span className="inline-block text-xs bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 px-2 py-0.5 rounded-full font-medium">
            Verified
          </span>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="space-y-1">
            <label
              htmlFor="courierBank"
              className="block text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Bank
            </label>
            <select
              id="courierBank"
              value={bankCode}
              onChange={(event) => {
                setBankCode(event.target.value);
                setAccountName("");
              }}
              onBlur={resolveAccount}
              className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-4 py-2.5 text-sm text-gray-900 dark:text-white transition-colors focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-200 dark:focus:ring-green-900"
            >
              <option value="">Select your bank</option>
              {banks.map((bank) => (
                <option key={bank.code} value={bank.code}>
                  {bank.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="courierAccountNumber"
              className="block text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Account Number
            </label>
            <input
              id="courierAccountNumber"
              inputMode="numeric"
              maxLength={10}
              value={accountNumber}
              onChange={(event) => {
                const digits = event.target.value.replace(/\D/g, "").slice(0, 10);
                setAccountNumber(digits);
                setAccountName("");
              }}
              onBlur={resolveAccount}
              placeholder="10-digit account number"
              className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-4 py-2.5 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 transition-colors focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-200 dark:focus:ring-green-900"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
              Account Name
            </label>
            <div
              className={`w-full rounded-lg border px-4 py-2.5 text-sm transition-colors ${
                accountName
                  ? "border-green-300 bg-green-50 dark:border-green-700 dark:bg-green-900/20 text-green-800 dark:text-green-300 font-medium"
                  : "border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-900/50 text-gray-400"
              }`}
            >
              {resolving
                ? "Verifying..."
                : accountName || "Auto-filled after we verify your account"}
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            {hasExisting && (
              <button
                type="button"
                onClick={() => {
                  setEditMode(false);
                  setBankCode("");
                  setAccountNumber("");
                  setAccountName("");
                }}
                className="flex-1 bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-200 font-semibold py-2.5 rounded-xl text-sm hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
              >
                Cancel
              </button>
            )}
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !accountName}
              className="flex-1 bg-green-500 hover:bg-green-600 text-white font-semibold py-2.5 rounded-xl text-sm transition-colors disabled:opacity-50"
            >
              {saving ? "Saving..." : hasExisting ? "Update Account" : "Save Payout Account"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
