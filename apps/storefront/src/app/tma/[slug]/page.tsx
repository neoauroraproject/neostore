import { fetchCatalog } from '@/lib/catalog';
import { MiniAppProvider } from '@/components/miniapp/MiniAppProvider';
import { MiniAppShell } from '@/components/miniapp/MiniAppShell';
import { MiniShopHome } from '@/components/miniapp/MiniShopViews';

export default async function TmaHomePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const catalog = await fetchCatalog(slug);
  return (
    <MiniAppProvider slug={slug}>
      <MiniAppShell slug={slug} storeTitle={catalog.store.title} title="Shop">
        <MiniShopHome catalog={catalog} />
      </MiniAppShell>
    </MiniAppProvider>
  );
}
