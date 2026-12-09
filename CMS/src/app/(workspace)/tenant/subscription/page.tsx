'use client';
import {  createFileRoute  } from "@/src/lib/router-compat";
import SubscriptionPage from "@/src/app/(workspace)/subscription/page";



function TenantSubscriptionRoute() {
  return (
    <div className="w-full min-w-0 space-y-4 page-enter">
      <SubscriptionPage />
    </div>
  );
}

export default TenantSubscriptionRoute;
