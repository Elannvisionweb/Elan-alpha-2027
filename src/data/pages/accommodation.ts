import type { PageIntro } from './types'

/**
 * ACCOMMODATION — from the fest's accommodation doc (Website Page + Insta Post tabs)
 * and its two linked guides (Accommodation Guide for prices, what's provided, meals
 * and rules; Transportation Guide for routes and the campus buses).
 *
 * The guide also lists check-in / check-out times, but they disagree with the stay
 * dates, so the page sends people to the guide for timings instead of printing them.
 */
export const accommodationIntro: PageIntro = {
  act: 'Act VI',
  eyebrow: 'Accommodation',
  title: 'Stay the Night',
  script: 'wake up in the middle of the action',
  intro:
    'Elan & nVision 2027 runs from January 8th to 10th. Stay on the IIT Hyderabad campus and you are never more than a walk from the next show.',
  art: { src: '/assets/collage-moon.webp', alt: 'A stone crescent moon with a face, surrounded by gold stars and sheet music', w: 570, h: 680 },
}

export const bookingUrl = 'https://unstop.com/p/accommodation-for-elan-nvision-2027-iit-hyderabad-1831595'

export const hero = {
  tag: 'Registrations live now',
  title: 'Accommodation',
  dates: '8th – 10th January 2027',
  ribbon: 'Limited spots available',
  badge: ['Book', 'early'],
  lede: 'Live the best three days of your life at Elan & nVision.',
}

export const welcome = {
  kicker: "Welcome to Elan & nVision 2027, IIT Hyderabad's annual techno-cultural fest!",
  text: 'Three days of competitions, concerts, workshops and proshows, from January 8th to 10th. To get the most out of it, we strongly recommend staying on the IIT Hyderabad campus itself: the 560-acre campus becomes the fest, and you wake up in the middle of the action.',
}

/** the two boxes from the Insta post */
export const perks = [
  { title: 'Every show, all three days', text: 'Exclusive access to all concerts, events and proshows across the three days.' },
  { title: 'Live on campus', text: 'Reside on the IIT Hyderabad campus and experience the fest at its fullest.' },
]

export const details = [
  { label: 'Venue', value: 'IIT Hyderabad', sub: 'Kandi, Sangareddy, Telangana' },
  { label: 'Rooms', value: 'Student hostels', sub: 'Separate for boys and girls; single or double sharing, by availability' },
  { label: 'Dates', value: 'Jan 8 – 10, 2027', sub: 'One, two or three nights' },
]

/** the three fest nights; a stay is any unbroken run of them */
export const nights = [
  { day: 1, date: 'Jan 8', weekday: 'Fri' },
  { day: 2, date: 'Jan 9', weekday: 'Sat' },
  { day: 3, date: 'Jan 10', weekday: 'Sun' },
] as const

export type StayOption = {
  /** first and last night, 1-based */
  from: 1 | 2 | 3
  to: 1 | 2 | 3
  name: string
  dates: string
  /** per person */
  price: number
  /** per person, for a group of 5 or more */
  group: number
}

export const stayOptions: StayOption[] = [
  { from: 1, to: 1, name: 'Day 1 Stay', dates: 'January 8', price: 1099, group: 999 },
  { from: 2, to: 2, name: 'Day 2 Stay', dates: 'January 9', price: 1299, group: 1199 },
  { from: 3, to: 3, name: 'Day 3 Stay', dates: 'January 10', price: 1299, group: 1199 },
  { from: 1, to: 2, name: 'Day (1+2) Stay', dates: 'January 8 – 9', price: 2099, group: 1999 },
  { from: 2, to: 3, name: 'Day (2+3) Stay', dates: 'January 9 – 10', price: 2199, group: 2099 },
  { from: 1, to: 3, name: 'Day (1+2+3) Stay', dates: 'January 8 – 10', price: 2999, group: 2799 },
]

export const nightsIn = (o: StayOption) => o.to - o.from + 1

/** which mornings breakfast is included, from the guide's meal plan */
export function mealsFor(o: StayOption) {
  const n = nightsIn(o)
  if (n === 1) return 'On your check-out day.'
  if (n === 2) return 'The morning after check-in, and on your check-out day.'
  return 'On Day 2, Day 3 and your check-out day.'
}

export const groupOffer = 'Groups of 5 or more get the bracketed combo price, per person.'

export const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`

export const bookingNotes = [
  { title: 'Book in advance', text: 'Advance booking is strongly recommended. Rooms go fast in fest week.' },
  { title: 'On-spot is a gamble', text: 'On-spot accommodation depends on what is left, and is not guaranteed.' },
  { title: 'Your room comes to you', text: 'Room allocation details will be sent to you before the fest.' },
  { title: 'Staying longer', text: 'Extensions are subject to availability.' },
  { title: 'No refunds', text: 'All payments are non-refundable and non-cancellable.' },
]

export const provided = ['One mattress and one pillow per person', 'Washrooms with built-in showers', 'Space for your luggage', 'Curtains (girls’ rooms)']

export const toBring = ['Bed sheets and pillow covers', 'Toiletries (buckets and mugs are not provided)', 'A padlock (rooms only have a sliding bolt)', 'Your college ID card']

export const prohibited = ['Alcohol', 'Drugs', 'Sharp objects', 'Explosives', 'Anything unsafe or illegal']

export const rules = [
  'Carry your college ID at all times on campus.',
  'Breaking the rules means disqualification, a heavy penalty and disciplinary action.',
  'Keep your room clean and follow campus rules.',
  'Outside vehicles park at the main gate parking.',
  'There are no lockers. Cloakrooms are available, but not liable for losses.',
  'UPI works at the stalls, and there are ATMs near the venue.',
  'Rooms next to your friends are not guaranteed.',
  'In any dispute, the Security and Organising teams have the final word.',
]

/* ───────────── getting here (Transportation Guide) ───────────── */

export type Route = { id: string; from: string; note: string; steps: string[] }

export const routes: Route[] = [
  {
    id: 'airport',
    from: 'RGIA Airport',
    note: 'Farthest out: take a cab.',
    steps: ['Book a cab to the IITH main gate (via Miyapur and Patancheru).'],
  },
  {
    id: 'miyapur',
    from: 'Miyapur Metro',
    note: 'The usual way in from the city.',
    steps: ['Cab straight to the IITH main gate, or', 'Bus 218, 218C, 250C, 219 or 217 (or an auto) to Patancheru', 'Then a bus or auto towards Sangareddy, down at the IITH gate'],
  },
  {
    id: 'lingampalli',
    from: 'Lingampalli',
    note: 'Closest railway station.',
    steps: ['A direct auto to the gate, or', 'Auto or bus 217 to Patancheru', 'Then on to the IITH gate (or Sangareddy X Road and an auto back)'],
  },
  {
    id: 'cherlapalli',
    from: 'Cherlapalli',
    note: 'The new railway terminal.',
    steps: ['Bus 250C, 219, 113M or 217 to Patancheru', 'Then a bus or auto to the IITH gate', 'If the bus won’t stop, get down at Sangareddy and auto back'],
  },
]

export const travelTips = [
  'Install the TSRTC Gamyam app to track city buses.',
  'A flyover is being built near the gate: you can’t cross the road there, so use the drop-off points.',
]

export const atTheGate = ['Security check at the main gate', 'Walk to the bus stop inside campus', 'Campus buses run every 10–15 minutes', 'Ask any guard if you’re stuck']

export const shuttles = [
  {
    name: 'Patancheru ⇄ IITH',
    times: ['8:00', '9:00', '10:00', '11:00', '16:00 – 23:00, hourly'],
    note: 'No service between 11:40 and 16:00.',
    track: 'https://go.fleetx.io/FLTXPL/dQPErbC',
  },
  {
    name: 'Miyapur ⇄ IITH',
    times: ['Weekdays 7:40 · 17:45', 'Sat & Sun 8:30 · 17:45'],
    note: 'Not on institute holidays.',
    track: 'https://go.fleetx.io/FLTXPL/h2S7a0A',
  },
]

export const placeLinks = [
  { label: 'Main Gate', href: 'https://maps.app.goo.gl/zKffhGSFXP7SaYHJ8' },
  { label: 'Hostel Circle', href: 'https://maps.app.goo.gl/xuTLowA5uCMZ4jBz6' },
  { label: 'Mess A', href: 'https://maps.app.goo.gl/q3RS1ueyp6RBfHt49' },
  { label: 'Mess B', href: 'https://maps.app.goo.gl/KLizZFzYE3i7H6jQ6' },
  { label: 'Main stage', href: 'https://maps.app.goo.gl/H5VGrK24eLiUQWvKA' },
  { label: 'OAT', href: 'https://maps.app.goo.gl/ehwU49ZSq31qEn5p7' },
  { label: 'A Block', href: 'https://maps.app.goo.gl/4AS1VZqPuYrBYc936' },
  { label: 'B Block', href: 'https://maps.app.goo.gl/WzN1q2a1Kgmdwwic9' },
  { label: 'C Block', href: 'https://maps.app.goo.gl/XK1bZYreh5cBYtqV9' },
  { label: 'LHC', href: 'https://maps.app.goo.gl/zFEiAffH6VmAMokH8' },
]

export const mapEmbed =
  'https://www.google.com/maps/embed?pb=!1m14!1m8!1m3!1d7606.628073993554!2d78.1185007!3d17.5878164!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3bcbefdc136bffbb%3A0x73414ff6594c9191!2sIndian%20Institute%20of%20Technology%20Hyderabad!5e0!3m2!1sen!2sin!4v1720524171417!5m2!1sen!2sin'

export const guides = [
  {
    title: 'Accommodation Guide',
    text: 'Check-in and check-out timings, hostel rules and safety guidelines.',
    href: 'https://docs.google.com/document/d/1cxe0v4mxOXn03XL1KjgCPA2A7njeTrl0/edit?usp=sharing&ouid=102653230768594091803&rtpof=true&sd=true',
  },
  {
    title: 'Transportation Guide',
    text: 'Every route to campus, bus numbers and the campus shuttle times.',
    href: 'https://docs.google.com/document/d/1557LQTjFe8ynG1-9kkEz7P4lIkgM1LYu/edit?usp=sharing&ouid=102653230768594091803&rtpof=true&sd=true',
  },
]

export const faqs = [
  { q: 'What are the accommodation dates for Elan & nVision 2027?', a: 'Accommodation is available from January 8th to January 10th, 2027.' },
  { q: 'Where is the accommodation located?', a: 'Accommodation is provided within the IIT Hyderabad campus.' },
  { q: 'What accommodation options are available?', a: 'You can book a 1-night, 2-night or 3-night stay, depending on your requirements and availability.' },
  { q: 'What is the accommodation charge?', a: 'Prices depend on the nights you pick: see the stay picker above. Groups of 5 or more get a lower per-person price.' },
  { q: 'Are there any discounts for group bookings?', a: 'Yes. Special discounted pricing is available for groups of 5 or more participants.' },
  { q: 'Can I book accommodation on arrival?', a: 'On-spot accommodation is subject to availability, so we strongly recommend booking in advance.' },
  { q: 'Is accommodation separate for boys and girls?', a: 'Yes. There are separate accommodation arrangements for male and female participants.' },
  { q: 'What is the refund or cancellation policy?', a: 'All accommodation payments are non-refundable and non-cancellable.' },
  { q: 'Where can I find detailed information about facilities and rules?', a: 'The Accommodation Guide linked on this page has the amenities, meals, check-in/check-out timings and regulations.' },
]

export const contacts = [
  { name: 'Naga Yaswanth', phone: '+91 79959 09652' },
  { name: 'Dhanusha', phone: '+91 91005 54426' },
  { name: 'Mythili', phone: '+91 91212 73608' },
  { name: 'Keerthi', phone: '+91 95537 29430' },
  { name: 'Sai Chaithanya', phone: '+91 91211 67707' },
  { name: 'Mohit Chandra', phone: '+91 83283 76670' },
  { name: 'Tarun', phone: '+91 88259 14252' },
]

export const transportContacts = [
  { name: 'Navaneeth', phone: '+91 75693 86406' },
  { name: 'Tulasi Bharadwaj', phone: '+91 93462 79511' },
  { name: 'Rudra', phone: '+91 76209 65331' },
]

export const tel = (phone: string) => `tel:${phone.replace(/\s+/g, '')}`

export const closing = { title: 'See you at Elan & nVision 2027!', text: 'Rooms are limited and they go early. Pick your nights and book your stay.' }

/* ───────────── older shapes still read by the Explore boards and panels ───────────── */

export const generalInfo = {
  charges: {
    title: 'Charges',
    price: `From ${rupees(999)}`,
    per: 'one night',
    text: `One night from ${rupees(1099)} per person (${rupees(999)} in a group of 5+); all three nights ${rupees(2999)} (${rupees(2799)}). Book on Unstop.`,
  },
  identification: {
    title: 'Identification',
    text: 'Carry your college ID at all times on campus. Payments are non-refundable and non-cancellable.',
  },
}

export const inclusions = [
  { title: 'Every show', text: perks[0].text },
  { title: 'Your bed', text: 'A mattress and pillow per person in the student hostels, separate for boys and girls.' },
  { title: 'Breakfast', text: 'Breakfast in the mess on the mornings of your stay, including check-out day.' },
  { title: 'Group offer', text: groupOffer },
]

export const gettingThere = [
  'From Miyapur Metro: a cab to the IITH main gate, or a bus to Patancheru and then towards Sangareddy.',
  'From Lingampalli or Cherlapalli: bus or auto to Patancheru, then on to the IITH gate.',
  'At the gate: security check, then the campus bus every 10–15 minutes.',
]
