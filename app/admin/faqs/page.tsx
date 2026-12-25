import type { Metadata } from 'next';
import AdminFAQs from '@/components/pages/admin/AdminFAQs';

export const metadata: Metadata = { title: 'Admin · FAQs' };

export default function Page() {
  return <AdminFAQs />;
}
