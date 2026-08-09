'use client';

import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Skeleton } from '@neostore/ui';
import { SellerShell } from '../../../../components/SellerShell';

/** Appearance is absorbed into Theme Editor — keep URL for bookmarks. */
export default function AppearanceRedirectPage() {
  const params = useParams<{ workspaceId: string }>();
  const router = useRouter();
  const workspaceId = params.workspaceId;

  useEffect(() => {
    router.replace(`/w/${workspaceId}/theme`);
  }, [router, workspaceId]);

  return (
    <SellerShell workspaceId={workspaceId}>
      <Skeleton height={120} radius={16} />
    </SellerShell>
  );
}
