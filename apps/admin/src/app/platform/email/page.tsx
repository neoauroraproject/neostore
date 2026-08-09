'use client';

import { ComingSoonPanel } from '../../../components/ComingSoonPanel';

export default function Page() {
  return (
    <ComingSoonPanel
      eyebrow="Communication"
      title="Email"
      description="Outbound mail is configured via platform SMTP settings. Use Settings for host, credentials, and test send."
      icon="mail"
      actionHref="/platform/settings"
      actionLabel="Open SMTP settings"
    />
  );
}
