'use client';

import { Button, EmptyState, PageHeader, type IconName } from '@neostore/ui';
import Link from 'next/link';

export function ComingSoonPanel({
  eyebrow,
  title,
  description,
  icon = 'spark',
  actionHref,
  actionLabel,
}: {
  eyebrow: string;
  title: string;
  description: string;
  icon?: IconName;
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <>
      <PageHeader eyebrow={eyebrow} title={title} description={description} />
      <EmptyState
        icon={icon}
        title="This area is not ready yet."
        description="Nothing to configure here for now. Use the link below if you need a related setting."
        action={
          actionHref && actionLabel ? (
            <Link href={actionHref}>
              <Button size="sm">{actionLabel}</Button>
            </Link>
          ) : undefined
        }
      />
    </>
  );
}
