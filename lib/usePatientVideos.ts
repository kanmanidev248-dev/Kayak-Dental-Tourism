'use client';

import { useEffect, useState } from 'react';
import { feedbackAPI } from './api';

/** A patient video review the clinic switched on in Admin → Patient Feedback. */
export interface PatientVideo {
  id: string;
  name: string;
  subject: string;
  message: string;
  videoSrc: string;
  stars: number;
}

/** Links to our own /uploads folder are made relative, so they work on any domain. */
const playable = (url?: string | null) => {
  if (!url) return '';
  const i = url.indexOf('/uploads/');
  return i > 0 && /^https?:\/\//i.test(url) ? url.slice(i) : url;
};

/**
 * The video reviews shown on the website (Home, Testimonials and Dental Tourism pages), in the
 * order Patient Feedback lists them. `null` while loading. Reloads when the visitor comes back
 * to the tab, so a change in the admin panel shows up without a full reload.
 */
export const usePatientVideos = (): PatientVideo[] | null => {
  const [videos, setVideos] = useState<PatientVideo[] | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await feedbackAPI.getPublished();
        const list: any[] = Array.isArray(res.data?.data) ? res.data.data : [];
        const next = list
          .filter((f) => f.isPublishedToTestimonials && playable(f.videoUrl))
          .map((f) => ({
            id: String(f._id),
            name: String(f.name || 'Patient'),
            subject: String(f.subject || ''),
            message: String(f.message || ''),
            videoSrc: playable(f.videoUrl),
            stars: Math.min(Math.max(Number(f.rating) || 5, 1), 5),
          }));
        if (!active) return;
        setVideos((prev) => {
          const key = (l: PatientVideo[] | null) => (l || []).map((v) => `${v.id}|${v.videoSrc}|${v.name}`).join(',');
          return prev && key(prev) === key(next) ? prev : next;
        });
      } catch (err) {
        console.warn('Patient reviews could not be loaded:', err);
        if (active) setVideos((prev) => prev ?? []);
      }
    };
    load();
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return videos;
};
