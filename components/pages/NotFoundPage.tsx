import React from 'react';
import Link from 'next/link';
import { Home, Search, Phone } from 'lucide-react';

const NotFoundPage: React.FC = () => {
  return (
    <main className="not-found-page" style={{
      minHeight: '70vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '140px 16px 64px',
      textAlign: 'center',
    }}>
      <div style={{ maxWidth: 560, width: '100%' }}>
        <p style={{ fontSize: 'clamp(4rem, 18vw, 7rem)', fontWeight: 800, lineHeight: 1, margin: 0, color: '#451271' }}>
          404
        </p>
        <h1 className="notfound-title" style={{ fontSize: 'clamp(1.35rem, 5vw, 1.9rem)', margin: '1rem 0 0.75rem', color: '#1e1b4b' }}>
          We couldn&rsquo;t find that page
        </h1>
        <p style={{ color: '#4b5563', lineHeight: 1.6, margin: '0 auto 2rem' }}>
          The link may be outdated or mistyped. Try one of these instead:
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', justifyContent: 'center' }}>
          <Link href="/" className="btn btn-purple" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Home size={16} /> Back to Home
          </Link>
          <Link href="/services" className="btn btn-outline-purple" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Search size={16} /> Browse Treatments
          </Link>
          <Link href="/contact" className="btn btn-outline-purple" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Phone size={16} /> Contact Us
          </Link>
        </div>
      </div>
    </main>
  );
};

export default NotFoundPage;
