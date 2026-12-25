'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ArrowUp } from 'lucide-react';
import Navbar from '@/components/Navbar/Navbar';
import Footer from '@/components/Footer/Footer';
import WhatsAppIcon from '@/components/icons/WhatsAppIcon';
import InstagramIcon from '@/components/icons/InstagramIcon';

/** Scrolls to the top on every new page, or to #section when the URL has one (retrying while content loads). */
function ScrollManager() {
  const pathname = usePathname();

  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.replace('#', ''));
    if (!id) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      return;
    }
    const scrollToTarget = () => {
      const element = document.getElementById(id);
      if (!element) return false;
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return true;
    };
    if (scrollToTarget()) return;
    const timers = [80, 250, 550].map((ms) => setTimeout(scrollToTarget, ms));
    return () => timers.forEach(clearTimeout);
  }, [pathname]);

  return null;
}

/** Header, footer and floating buttons shared by every public page. */
export default function SiteShell({ children }: { children: React.ReactNode }) {
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    const handleScroll = () => setShowScrollTop(window.scrollY > 350);
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <>
      <ScrollManager />
      <Navbar />
      {children}
      <Footer />

      <div className="floating-actions-container">
        {showScrollTop && (
          <button
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label="Scroll to top"
            className="floating-action-btn floating-scroll-top"
          >
            <ArrowUp size={24} color="#ffffff" strokeWidth={2.5} />
          </button>
        )}

        <a
          href="https://www.instagram.com/kayal_dentalcare/"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Follow us on Instagram"
          className="floating-action-btn floating-instagram"
        >
          <InstagramIcon size={26} color="#ffffff" />
        </a>

        <a
          href="https://wa.me/919361196419?text=Hello%20Kayal%20Dental%20Care"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat on WhatsApp"
          className="floating-action-btn floating-whatsapp"
        >
          <WhatsAppIcon size={28} color="#ffffff" />
        </a>
      </div>
    </>
  );
}
