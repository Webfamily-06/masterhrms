'use client';

import React from "react";
import { UnifiedChatApp } from "@/components/chat/unified-chat-app";

export default function CustomerMessengerPage() {
  return <UnifiedChatApp initialMode="chats" workspacePrefix="/customer" />;
}
