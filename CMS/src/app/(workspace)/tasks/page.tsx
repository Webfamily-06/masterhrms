"use client";

import React from "react";
import { ProjectsAddonWorkspace } from "@/components/projects-addon/projects-addon-workspace";

export default function TasksPage() {
  return <ProjectsAddonWorkspace portalMode="tenant" initialTab="tasks" initialTasksView="table" />;
}
