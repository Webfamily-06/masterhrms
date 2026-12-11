"use client";

import { useParams } from "next/navigation";
import { ProposalDetailView } from "@/components/proposals/proposal-detail-view";

export default function ProposalDetailPage() {
  const params = useParams();
  const id = typeof params?.id === "string" ? params.id : Array.isArray(params?.id) ? params.id[0] : "";
  return <ProposalDetailView proposalId={id} />;
}
