'use client';

import { ComingSoonPanel } from '../../../components/ComingSoonPanel';

export default function Page() {
  return (
    <ComingSoonPanel
      eyebrow="Marketplace"
      title="Orders"
      description="Platform orders administration will connect to dedicated NestJS endpoints."
      icon="orders"
    />
  );
}
