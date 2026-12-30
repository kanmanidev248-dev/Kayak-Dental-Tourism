import { requireAdmin } from '@/lib/server/auth';
import { badRequest, json, readJson, serverError } from '@/lib/server/http';
import { cleanStr, isValidEmail, isValidPhone, publicWriteLimiter } from '@/lib/server/security';
import { feedbackStore } from '@/lib/server/content/feedback';
import { after } from 'next/server';
import { notifyNewMessage } from '@/lib/server/email';

/** Admin: full list including patient contact details. */
export async function GET(req: Request) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  try {
    const data = await feedbackStore.list();
    return json({ success: true, count: data.length, data });
  } catch (err) {
    return serverError('feedback', err);
  }
}

/**
 * A visitor sends feedback from the Contact page, with a video they uploaded first
 * (POST /api/appointments/upload).
 * "addedByAdmin": true (admin login required) is a review the clinic adds in Admin → Patient Feedback:
 * no emails are sent, it is marked as read, and it is shown on the website only if "showOnWebsite" is true.
 */
export async function POST(req: Request) {
  const parsed = await readJson(req);
  if (parsed.response) return parsed.response;
  const byAdmin = parsed.value.addedByAdmin === true;
  if (byAdmin) {
    const user = await requireAdmin(req);
    if (user instanceof Response) return user;
  } else {
    const limited = publicWriteLimiter(req);
    if (limited) return limited;
  }
  try {
    const body = parsed.value;
    const name = cleanStr(body.name, 100);
    const phone = cleanStr(body.phone, 30);
    const email = cleanStr(body.email, 254).toLowerCase();
    const subject = cleanStr(body.subject, 150) || 'General Inquiry';
    const message = cleanStr(body.message, 3000);
    const rating = Math.round(Number(body.rating));
    const videoUrl = cleanStr(body.videoUrl, 2048);

    const errors: string[] = [];
    if (name.length < 2) errors.push('Please enter your name.');
    if (!isValidEmail(email)) errors.push('Please enter a valid email address.');
    if (phone && !isValidPhone(phone)) errors.push('Please enter a valid phone number.');
    if (message.length < 5) errors.push('Please enter a message of at least 5 characters.');
    // A feedback video is required. It must have been uploaded through our own upload endpoint
    // (DB media, local uploads or Cloudinary) before the message is sent.
    if (!videoUrl) errors.push('Please upload a feedback video.');
    else if (!/^(\/api\/media\/\d+\/[a-f0-9]+|https?:\/\/\S+)$/i.test(videoUrl)) errors.push('Invalid video link.');
    if (errors.length) return badRequest(errors[0], errors);

    const item = await feedbackStore.create({
      name,
      phone,
      email,
      subject,
      message,
      rating: rating >= 1 && rating <= 5 ? rating : 5,
      status: byAdmin ? 'read' : 'unread',
      hasVideo: !!videoUrl,
      videoUrl: videoUrl || null,
      videoName: cleanStr(body.videoName, 150) || null,
      videoSize: cleanStr(body.videoSize, 20) || null,
      isPublishedToTestimonials: byAdmin && body.showOnWebsite === true,
    });

    console.log(`[Feedback] ${byAdmin ? 'Added by admin' : 'New feedback'} from: ${item.name} (Rating: ${item.rating}★)`);
    if (byAdmin) return json({ success: true, message: 'Feedback added', data: item }, 201);
    // "We got your message" to the visitor + "new message" notice to the clinic.
    after(() =>
      notifyNewMessage({ id: item.id, name, email, phone, subject, message, rating: item.rating, hasVideo: !!videoUrl }).catch((err) =>
        console.error('[Email] Message emails crashed:', err)
      )
    );
    return json({ success: true, message: 'Feedback received successfully', data: item }, 201);
  } catch (err) {
    return serverError('feedback', err, 'The message could not be saved. Please try again.');
  }
}
