import { createStore, compact, toArray } from '../store';
import { cleanStr } from '../security';


const INITIAL_DOCTORS = [
  {
    id: 1,
    _id: '1',
    name: 'Dr. Priya Sharma',
    qualification: 'BDS, MDS',
    specialization: 'General & Cosmetic Dentist',
    experience: 12,
    image: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&q=80&w=400',
    description: 'Dr. Priya is a highly experienced general and cosmetic dentist passionate about creating beautiful smiles with personalized patient care.',
    availability: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    id: 2,
    _id: '2',
    name: 'Dr. Ramesh Kumar',
    qualification: 'BDS, MDS (Orthodontics)',
    specialization: 'Orthodontist',
    experience: 10,
    image: 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&q=80&w=400',
    description: 'Dr. Ramesh specializes in braces and clear aligners, helping patients achieve straighter smiles with modern orthodontic techniques.',
    availability: ['Monday', 'Wednesday', 'Friday', 'Saturday'],
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    id: 3,
    _id: '3',
    name: 'Dr. Anitha Rao',
    qualification: 'BDS, MDS (Implantology)',
    specialization: 'Implantologist',
    experience: 8,
    image: 'https://images.unsplash.com/photo-1594824813689-f52914101e4a?auto=format&fit=crop&q=80&w=400',
    description: 'Dr. Anitha is an expert in dental implants, offering patients a permanent solution for missing teeth with natural-looking results.',
    availability: ['Tuesday', 'Thursday', 'Saturday'],
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    id: 4,
    _id: '4',
    name: 'Dr. Karthik Nair',
    qualification: 'BDS, MDS (Pediatric Dentistry)',
    specialization: 'Pediatric Dentist',
    experience: 7,
    image: 'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&q=80&w=400',
    description: "Dr. Karthik specializes in children's dentistry, creating a fun and comfortable environment to build healthy dental habits from an early age.",
    availability: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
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
    const exp = parseInt(body.experience ?? '0', 10);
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
