'use client';

import React, { useLayoutEffect, useRef, useState } from 'react';
import './ReviewQuote.css';

interface Props {
  /** The patient's written review (from Admin → Patient Feedback). Nothing is shown when empty. */
  message?: string;
  /** `dark` for text on the purple Home page cards. */
  tone?: 'light' | 'dark';
  /** Lines shown before "Read more". */
  lines?: number;
  /** Told when the full text is opened or closed, so a slider can pause while it is read. */
  onToggle?: (open: boolean) => void;
}

/** A patient's written review under their video, cut to a few lines with "Read more". */
const ReviewQuote: React.FC<Props> = ({ message, tone = 'light', lines = 3, onToggle }) => {
  const text = (message || '').trim();
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);

  // Only offer "Read more" when the text is actually cut off.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const measure = () => setLong(el.scrollHeight - el.clientHeight > 2);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text, open]);

  // A card that slides away while open must not keep its slider paused.
  const toggleRef = useRef(onToggle);
  toggleRef.current = onToggle;
  const openRef = useRef(open);
  openRef.current = open;
  useLayoutEffect(() => () => { if (openRef.current) toggleRef.current?.(false); }, []);

  if (!text) return null;

  return (
    <div className={`review-quote review-quote--${tone}`}>
      <p
        ref={ref}
        className={`review-quote__text ${open ? 'is-open' : ''}`}
        style={{ '--review-lines': lines } as React.CSSProperties}
      >
        “{text}”
      </p>
      {(long || open) && (
        <button
          type="button"
          className="review-quote__more"
          aria-expanded={open}
          onClick={(e) => { e.stopPropagation(); const next = !open; setOpen(next); onToggle?.(next); }}
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          {open ? 'Show less' : 'Read more'}
        </button>
      )}
    </div>
  );
};

export default ReviewQuote;
