'use client';

import { ComingSoonPanel } from '../../../components/ComingSoonPanel';

export default function Page() {
  return (
    <ComingSoonPanel
      eyebrow="Marketplace"
      title="Customers"
      description="Platform customers administration will connect to dedicated NestJS endpoints."
      icon="users"
    />
  );
}
