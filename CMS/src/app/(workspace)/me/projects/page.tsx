"use client";

import React from "react";
import { ProjectsAddonWorkspace } from "@/components/projects-addon/projects-addon-workspace";

export default function EmployeeProjectsPage() {
  return <ProjectsAddonWorkspace portalMode="employee" initialTab="overview" initialTasksView="kanban" />;
}
