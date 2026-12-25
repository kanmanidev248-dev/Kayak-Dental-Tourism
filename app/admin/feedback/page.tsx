import type { Metadata } from 'next';
import AdminFeedback from '@/components/pages/admin/AdminFeedback';

export const metadata: Metadata = { title: 'Admin · Feedback' };

export default function Page() {
  return <AdminFeedback />;
}
