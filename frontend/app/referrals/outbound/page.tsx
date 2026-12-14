import React, { Suspense } from "react";
import { ReferralListView } from "@/components/referrals/ReferralListView";

export default function OutboundReferralsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading...</div>}>
      <ReferralListView direction="outbound" />
    </Suspense>
  );
}
