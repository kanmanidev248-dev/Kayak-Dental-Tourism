import type { Metadata } from 'next';
import SiteShell from '@/components/SiteShell/SiteShell';
import NotFoundPage from '@/components/pages/NotFoundPage';

export const metadata: Metadata = { title: 'Page Not Found' };

// Unknown URLs keep the site header and footer so visitors can find their way on.
export default function NotFound() {
  return (
    <SiteShell>
      <NotFoundPage />
    </SiteShell>
  );
}
