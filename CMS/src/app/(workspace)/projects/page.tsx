"use client";

import React from "react";
import { ProjectsAddonWorkspace } from "@/components/projects-addon/projects-addon-workspace";

export default function ProjectsPage() {
  return <ProjectsAddonWorkspace portalMode="tenant" initialTab="overview" initialTasksView="kanban" />;
}
