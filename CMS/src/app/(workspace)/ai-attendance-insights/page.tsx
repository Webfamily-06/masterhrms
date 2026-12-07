'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';

export default function AIAttendanceInsightsRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/hr/analytics/people-ai');
  }, [router]);

  return (
    <div className="flex h-[50vh] w-full flex-col items-center justify-center gap-2">
      <Loader2 className="h-6 w-6 animate-spin text-primary" />
      <p className="text-xs text-muted-foreground">Redirecting to Live People Analytics &amp; AI Copilot...</p>
    </div>
  );
}
