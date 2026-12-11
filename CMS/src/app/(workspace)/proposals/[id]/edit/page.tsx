"use client";

import { useParams } from "next/navigation";
import { ProposalForm } from "@/components/proposals/proposal-form";

export default function EditProposalPage() {
  const params = useParams();
  const id = typeof params?.id === "string" ? params.id : Array.isArray(params?.id) ? params.id[0] : "";
  return <ProposalForm mode="edit" proposalId={id} />;
}
