"use client";

import * as React from "react";

/**
 * Marks everything rendered inside a Dialog / Sheet / Drawer. Tabs inside an overlay stay
 * in-place (they are NOT hoisted into the sidebar "Page Menu").
 */
export const OverlayScopeContext = React.createContext(false);

export function OverlayScope({ children }: { children: React.ReactNode }) {
  return <OverlayScopeContext.Provider value={true}>{children}</OverlayScopeContext.Provider>;
}
