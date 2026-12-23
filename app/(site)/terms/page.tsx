import type { Metadata } from 'next';
import { TermsPage } from '@/components/pages/LegalPage';

export const metadata: Metadata = { title: 'Terms of Service' };

export default function Page() {
  return <TermsPage />;
}
