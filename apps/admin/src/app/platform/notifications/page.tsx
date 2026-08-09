'use client';

import { ComingSoonPanel } from '../../../components/ComingSoonPanel';

export default function Page() {
  return (
    <ComingSoonPanel
      eyebrow="Communication"
      title="Notifications"
      description="Platform notifications administration will connect to dedicated NestJS endpoints."
      icon="bell"
    />
  );
}
