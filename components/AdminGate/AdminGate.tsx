'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { hasValidSession } from '@/lib/auth';

/**
 * The admin session lives in localStorage, which only exists in the browser.
 * Admin pages therefore render only after this check has run on the client;
 * without a valid session every page except /admin/login sends you to the login page.
 */
export default function AdminGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    if (pathname === '/admin/login' || hasValidSession()) {
      setAllowed(true);
    } else {
      setAllowed(false);
      router.replace('/admin/login');
    }
  }, [pathname, router]);

  if (!allowed) return <div style={{ minHeight: '60vh' }} aria-busy="true" />;
  return <>{children}</>;
}
