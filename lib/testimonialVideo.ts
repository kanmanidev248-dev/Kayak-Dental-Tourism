import type { Testimonial } from './types';

/*
 * A testimonial added in Admin → Testimonials can carry a video. Its link is kept in the
 * testimonial's `image` field with this marker on the end, so the website knows to show it as a
 * video review.
 *
 * "Publish to Testimonials" in Contact Messages also stores the visitor's video link in `image`,
 * but without the marker: those videos are shown through the published message instead, and
 * disappear when it is unpublished.
 */
const VIDEO_MARK = '#testimonial-video';

/** The value to save in `image` for a video uploaded in the admin form. */
export const markTestimonialVideo = (url: string) => (url ? `${url}${VIDEO_MARK}` : '');

/** The video link of a testimonial added with a video in the admin panel, or ''. */
export const testimonialVideoUrl = (t: Pick<Testimonial, 'image'>): string => {
  const image = t.image || '';
  if (!image.endsWith(VIDEO_MARK)) return '';
  const url = image.slice(0, -VIDEO_MARK.length);
  // Absolute links to our own /uploads folder are shown as relative links (works on any domain).
  const i = url.indexOf('/uploads/');
  return i > 0 && /^https?:\/\//i.test(url) ? url.slice(i) : url;
};

/** True for a plain written review: no video and no photo/video link from Contact Messages. */
export const isWrittenTestimonial = (t: Pick<Testimonial, 'image'>) => !t.image;
