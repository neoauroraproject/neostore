import { fetchCatalog } from '@/lib/catalog';
import { MiniAppProvider } from '@/components/miniapp/MiniAppProvider';
import { MiniAppShell } from '@/components/miniapp/MiniAppShell';
import { MiniAccount } from '@/components/miniapp/MiniOrdersAccount';

export default async function TmaAccountPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const catalog = await fetchCatalog(slug);
  return (
    <MiniAppProvider slug={slug}>
      <MiniAppShell slug={slug} storeTitle={catalog.store.title} title="Account">
        <MiniAccount storeTitle={catalog.store.title} />
      </MiniAppShell>
    </MiniAppProvider>
  );
}
