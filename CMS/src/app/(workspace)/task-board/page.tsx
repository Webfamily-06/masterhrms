"use client";

import React from "react";
import { ProjectsAddonWorkspace } from "@/components/projects-addon/projects-addon-workspace";

export default function TaskBoardPage() {
  return <ProjectsAddonWorkspace portalMode="tenant" initialTab="tasks" initialTasksView="kanban" />;
}
