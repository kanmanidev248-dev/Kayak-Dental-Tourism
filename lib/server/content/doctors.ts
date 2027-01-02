import { createStore, compact, toArray } from '../store';
import { cleanStr } from '../security';


// The clinic's two doctors (same as the Team page).
const INITIAL_DOCTORS = [
  {
    id: 1,
    _id: '1',
    name: 'Dr. V. Sahaana',
    qualification: 'BDS., FDS., FMC.',
    specialization: 'Founder & Chief Dental Surgeon · Root Canal (Fellowship)',
    experience: 10,
    image: '/assets/dr-sahaana.webp',
    description: 'Dental surgeon certified and root canal specialist dedicated to advanced painless endodontic treatments and comprehensive dental care.',
    availability: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    id: 2,
    _id: '2',
    name: 'Dr. M.A. Fysal Yousuf',
    qualification: 'BDS., FDS.',
    specialization: 'Dental Surgeon · Root Canal (Fellowship)',
    experience: 0,
    image: '',
    description: 'Dental surgeon with a fellowship in root canal treatment, focused on gentle and painless care.',
    availability: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    status: 'active',
    createdAt: new Date().toISOString(),
  },
];

const DEFAULT_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const formatDoctor = (d: any) => ({
  ...d,
  _id: String(d.id),
  experience: Number(d.experience) || 0,
  availability: toArray(d.availability).filter((x) => WEEKDAYS.includes(x)),
  status: d.status === 'inactive' ? 'inactive' : 'active',
});

export const doctorStore = createStore({
  model: 'doctor',
  file: 'doctors.json',
  seed: INITIAL_DOCTORS,
  orderBy: { createdAt: 'asc' },
  sort: (a, b) => (Number(a.id) || 0) - (Number(b.id) || 0),
  format: formatDoctor,
  toDb: (d) =>
    compact({
      name: d.name,
      qualification: d.qualification,
      specialization: d.specialization,
      experience: d.experience,
      image: d.image,
      description: d.description,
      availability: d.availability !== undefined ? JSON.stringify(toArray(d.availability)) : undefined,
      status: d.status,
    }),
});

/** Read and validate doctor fields from a (multipart) request body. */
export const readDoctorBody = (body: any, partial: boolean) => {
  const data: Record<string, any> = {};
  const errors: string[] = [];
  const has = (k: string) => body[k] !== undefined;

  if (!partial || has('name')) {
    data.name = cleanStr(body.name, 100);
    if (data.name.length < 2) errors.push('Doctor name is required.');
  }
  if (!partial || has('qualification')) data.qualification = cleanStr(body.qualification, 150);
  if (!partial || has('specialization')) data.specialization = cleanStr(body.specialization, 150);
  if (!partial || has('description')) data.description = cleanStr(body.description, 3000);
  if (!partial || has('experience')) {
    // Left empty in the form → 0 years (not shown on the website).
    const rawExp = String(body.experience ?? '').trim();
    const exp = rawExp === '' ? 0 : parseInt(rawExp, 10);
    if (isNaN(exp) || exp < 0 || exp > 70) errors.push('Experience must be between 0 and 70 years.');
    data.experience = isNaN(exp) ? 0 : exp;
  }
  if (!partial || has('availability')) {
    const days = toArray(body.availability).filter((d) => WEEKDAYS.includes(d));
    data.availability = days.length ? days : DEFAULT_DAYS;
  }
  if (!partial || has('status')) data.status = body.status === 'inactive' ? 'inactive' : 'active';
  if (has('image') && typeof body.image === 'string') data.image = cleanStr(body.image, 2048);
  return { data, errors };
};
