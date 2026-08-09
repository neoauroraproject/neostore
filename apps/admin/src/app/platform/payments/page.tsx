'use client';

import { ComingSoonPanel } from '../../../components/ComingSoonPanel';

export default function Page() {
  return (
    <ComingSoonPanel
      eyebrow="Finance"
      title="Payments"
      description="Platform payments administration will connect to dedicated NestJS endpoints."
      icon="credit"
    />
  );
}
