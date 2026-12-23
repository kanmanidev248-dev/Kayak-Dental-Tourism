import { json, serverError } from '@/lib/server/http';
import { feedbackStore } from '@/lib/server/content/feedback';

/** Public: only feedback the clinic has explicitly published, without any contact details. */
export async function GET() {
  try {
    const data = (await feedbackStore.list({ isPublishedToTestimonials: true })).map(
      ({ _id, name, subject, message, rating, createdAt, hasVideo, videoUrl, isPublishedToTestimonials }) => ({
        _id,
        name,
        subject,
        message,
        rating,
        createdAt,
        hasVideo,
        videoUrl,
        isPublishedToTestimonials,
      })
    );
    return json({ success: true, count: data.length, data });
  } catch (err) {
    return serverError('feedback', err);
  }
}
