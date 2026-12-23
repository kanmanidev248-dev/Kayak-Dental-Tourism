import type { Metadata } from 'next';
import FAQsPage from '@/components/pages/FAQsPage';

export const metadata: Metadata = { title: 'FAQs' };

export default function Page() {
  return <FAQsPage />;
}
