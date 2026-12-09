import React from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';

/**
 * Legacy `/apps/chat` entry point — forwards transparently to `/chat`
 * preserving any `threadId`, `callId`, or `mode` deep-link parameters.
 */
export default function LegacyChatRedirect() {
  const params = useLocalSearchParams<{
    mode?: string;
    threadId?: string;
    callId?: string;
  }>();

  return (
    <Redirect
      href={{
        pathname: '/chat' as never,
        params: {
          ...(params.mode ? { mode: params.mode } : {}),
          ...(params.threadId ? { threadId: params.threadId } : {}),
          ...(params.callId ? { callId: params.callId } : {}),
        },
      }}
    />
  );
}
