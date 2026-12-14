"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { ReferralForm } from "@/components/referrals/ReferralForm";
import { apiRequest } from "@/lib/api";
import type { Referral } from "@/types/crm";

export default function EditReferralPage() {
  const params = useParams();
  const id = params.id as string;
  const [referral, setReferral] = useState<Referral | null>(null);

  useEffect(() => {
    apiRequest<Referral>(`/referrals/${id}`).then(setReferral).catch(() => {});
  }, [id]);

  return (
    <AppShell
      title={referral ? `Edit ${referral.referral_code}` : "Edit Referral"}
      breadcrumbs={[
        { label: "Dashboard", href: "/" },
        { label: referral?.referral_code || "Referral", href: `/referrals/${id}` },
        { label: "Edit" },
      ]}
    >
      {referral ? (
        <ReferralForm existingReferral={referral} />
      ) : (
        <div className="p-6 text-sm text-slate-500">Loading referral...</div>
      )}
    </AppShell>
  );
}
