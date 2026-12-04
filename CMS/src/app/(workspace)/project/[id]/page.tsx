"use client";

import React from "react";
import { useParams } from "next/navigation";
import { ProjectsAddonWorkspace } from "@/components/projects-addon/projects-addon-workspace";

export default function ProjectDetailPage() {
  const params = useParams();
  const id = String(params?.id || "");
  return (
    <ProjectsAddonWorkspace
      portalMode="tenant"
      initialProjectId={id || null}
      initialTab="overview"
      initialTasksView="kanban"
    />
  );
}
