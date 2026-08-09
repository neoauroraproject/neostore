'use client';

import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';

export default function Page() {
  const params = useParams<{ workspaceId: string }>();
  const router = useRouter();

  useEffect(() => {
    router.replace(`/w/${params.workspaceId}/settings#notifications`);
  }, [params.workspaceId, router]);

  return (
    <main className="ns-container" style={{ paddingTop: 48 }}>
      <p style={{ color: 'var(--ns-muted)' }}>Opening store settings…</p>
    </main>
  );
}
