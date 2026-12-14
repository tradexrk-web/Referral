"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { ReferralForm } from "@/components/referrals/ReferralForm";

function NewReferralInner() {
  const sp = useSearchParams();
  const dir = sp.get("direction") === "outbound" ? "outbound" : "inbound";
  return (
    <AppShell
      title="Create New Referral"
      breadcrumbs={[
        { label: "Dashboard", href: "/" },
        { label: "Referrals", href: `/referrals/${dir}` },
        { label: "New Referral" },
      ]}
    >
      <ReferralForm initialDirection={dir} />
    </AppShell>
  );
}

export default function NewReferralPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading form...</div>}>
      <NewReferralInner />
    </Suspense>
  );
}
