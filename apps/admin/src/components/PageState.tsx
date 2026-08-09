'use client';

import type { ReactNode } from 'react';
import { Button, EmptyState, Skeleton, type IconName } from '@neostore/ui';

export function PageState({
  loading,
  error,
  empty,
  denied,
  offline,
  children,
  skeleton,
  emptyTitle = 'Nothing here yet',
  emptyDescription,
  emptyIcon = 'spark',
  emptyAction,
  onRetry,
}: {
  loading?: boolean;
  error?: string | null;
  empty?: boolean;
  denied?: boolean;
  offline?: boolean;
  children?: ReactNode;
  skeleton?: ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyIcon?: IconName;
  emptyAction?: ReactNode;
  onRetry?: () => void;
}) {
  if (loading) {
    return (
      <>
        {skeleton || (
          <div style={{ display: 'grid', gap: 12 }}>
            <Skeleton height={48} radius={12} />
            <Skeleton height={160} radius={16} />
            <Skeleton height={220} radius={16} />
          </div>
        )}
      </>
    );
  }

  if (denied) {
    return (
      <EmptyState
        icon="lock"
        title="Permission denied"
        description="You do not have access to this resource in the current context."
      />
    );
  }

  if (offline) {
    return (
      <EmptyState
        icon="alert"
        title="You appear offline"
        description="Check your connection and try again."
        action={
          onRetry ? (
            <Button size="sm" onClick={onRetry}>
              Retry
            </Button>
          ) : undefined
        }
      />
    );
  }

  if (error) {
    return (
      <EmptyState
        icon="alert"
        title="Something went wrong"
        description={error}
        action={
          onRetry ? (
            <Button size="sm" onClick={onRetry}>
              Retry
            </Button>
          ) : undefined
        }
      />
    );
  }

  if (empty) {
    return (
      <EmptyState
        icon={emptyIcon}
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    );
  }

  return <>{children}</>;
}
