'use client';

import { ComingSoonPanel } from '../../../components/ComingSoonPanel';

export default function Page() {
  return (
    <ComingSoonPanel
      eyebrow="Finance"
      title="Transactions"
      description="Platform transactions administration will connect to dedicated NestJS endpoints."
      icon="inbox"
    />
  );
}
