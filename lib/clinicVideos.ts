import { SITE_VIDEOS } from './siteVideos';

/**
 * The clinic's own four patient videos. They are added once to Patient Feedback (shown on the
 * website), so the admin can hide or delete them there like any other review
 * (see lib/server/clinicVideos.ts). The website itself only shows what Patient Feedback allows.
 */
export interface ClinicVideo {
  key: string;
  name: string;
  subject: string;
  message: string;
  videoUrl: string;
  videoName: string;
}

export const CLINIC_VIDEOS: ClinicVideo[] = [
  {
    key: 'review4',
    name: 'Prashansa Meyn',
    subject: 'Root Canals & Crowns',
    message: "I visited Kayal Dental Clinic where Dr. Sahana treated me for multiple root canals, crown placements, and a tooth extraction which was absolutely painless. Before the treatment, I had serious difficulty chewing solid foods, and now I can comfortably eat any food! The entire team at Kayal Dental was extremely empathetic, welcoming, and even adjusted appointment timings to fit my vacation schedule. A heartfelt thank you to Dr. Sahana and the whole team!",
    videoUrl: SITE_VIDEOS.review4,
    videoName: 'review4.mp4',
  },
  {
    key: 'review3',
    name: 'Tony',
    subject: 'Root Canals & Dental Checkup',
    message: "I work in Denmark and came to Kayal Dental Clinic for dental checkups and treatments after my wife had an amazing experience with Dr. Sahana. Dr. Sahana, Dr. Usha, and Dr. Bhaskar performed my root canal procedures in a very gentle and completely painless manner. We are all extremely happy with the results. I highly recommend Kayal Dental Clinic for international patients from anywhere in the world!",
    videoUrl: SITE_VIDEOS.review3,
    videoName: 'review3.mp4',
  },
  {
    key: 'client-review1',
    name: 'Anitha',
    subject: 'Dental Implants & Smile Makeover',
    message: '',
    videoUrl: SITE_VIDEOS.clientReview1,
    videoName: 'client-review1.mp4',
  },
  {
    key: 'client-review2',
    name: 'Marcus Tan',
    subject: 'Full Mouth Rehabilitation',
    message: '',
    videoUrl: SITE_VIDEOS.clientReview2,
    videoName: 'client-review2.mp4',
  },
];
