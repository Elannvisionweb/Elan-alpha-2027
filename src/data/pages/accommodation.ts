import type { PageIntro } from './types'

/** ACCOMMODATION — content from the fest's current site (Frontend/src/pages/Accommodation, data/faqs.js). */
export const accommodationIntro: PageIntro = {
  act: 'Act VI',
  eyebrow: 'Accommodation',
  title: 'Rest Among Us',
  script: 'the tents stay open all night',
  intro:
    'We are delighted to announce that the fest is scheduled to take place from January 8th to January 10th. Designed as a comprehensive three-day celebration, the event promises a vibrant array of activities.',
  art: { src: '/assets/collage-moon.webp', alt: 'A stone crescent moon with a face, surrounded by gold stars and sheet music', w: 570, h: 680 },
}

export const stayText =
  'To ensure an optimal and seamless experience, we highly recommend securing accommodation directly within the IIT Hyderabad campus. By residing on-site, you will have the unique opportunity to fully immerse yourself in the festivities and enjoy unparalleled convenience throughout the duration of the event.'

export const bookingUrl = 'https://rzp.io/rzp/Cozfuh08'

export const generalInfo = {
  charges: {
    title: 'Charges',
    price: 'Rs 999',
    per: 'one night',
    text: 'The workshops will take place over the weekend, so we are offering accommodation for one night at Rs999 (Check-in at 5pm Saturday, check-out at 9:30am Sunday).',
  },
  identification: {
    title: 'Identification',
    text: 'You will be required to produce a valid government ID at the campus gate, failure to do so will result in denial of entry to the campus. (So please make sure to carry a government ID with you.)',
  },
}

/** "What are the inclusions in the accommodation charge?" from the FAQ, as the page's cards. */
export const inclusions = [
  { title: 'Your Room', text: 'A mattress, pillow and bed sheet as part of your room.' },
  { title: 'Every Meal', text: 'Food Coupons for all the meals in the mess for the duration of stay.' },
  { title: 'Informal Games', text: 'Entry for all the informal games specially arranged for people who opted for accommodation.' },
  { title: 'Campus Tour', text: 'A specially curated tour of the IITH campus.' },
]

export const gettingThere = [
  'The main gate lies on the road from Patancheru to Kandi. There’s a bunch of large signs and boards, so you can’t miss it.',
  'One can reach Patancheru by either bus or train.',
  'From Patancheru, one can reach the IIT main gate by either bus or auto.',
]
export const directionsDoc = 'https://docs.google.com/document/d/1ZQ-3vjjTGqcrJz5AlP-OnhCsuWZ6kTPfUqWmgh8EG2E/edit#heading=h.a3fdoraw0z8d'
export const mapEmbed =
  'https://www.google.com/maps/embed?pb=!1m14!1m8!1m3!1d7606.628073993554!2d78.1185007!3d17.5878164!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3bcbefdc136bffbb%3A0x73414ff6594c9191!2sIndian%20Institute%20of%20Technology%20Hyderabad!5e0!3m2!1sen!2sin!4v1720524171417!5m2!1sen!2sin'

export const faqs = [
  { q: 'How will I know if my accommodation is confirmed?', a: 'Our team will reach out to you to confirm your registration within a couple days of your submission.' },
  { q: 'Is there any refund policy?', a: 'No. Once the payment is done and your registration has been confirmed, there will be strictly no refunds.' },
  { q: 'Will rooms be provided on a single basis or a shared basis?', a: 'Owing to the large footfall of the fest, the rooms will be provided on a shared basis (2 people per room).' },
  { q: 'Will there be on-spot registrations for accommodation?', a: 'On-spot registrations are strictly subject to availability of rooms. So we strongly recommend registering ahead of time to avoid any inconvenience.' },
  { q: 'Are vehicles allowed inside the campus?', a: 'Vehicles from outside are strictly prohibited inside campus premises. Buses run to-and-fro from the main gate to all the major student areas, so you need not worry about transport needs inside the campus itself.' },
  { q: 'Does the accommodation fee include the food facility as well?', a: 'You shall be allowed free coupons to the student dining halls for the duration of your stay at the campus.' },
  { q: 'Will I be allowed to leave the campus during the night?', a: 'No, you are not permitted to exit the campus. In case of an emergency, a permit from one of the team members is required.' },
  { q: 'Is it possible for me to share a room with a friend?', a: 'A form will be floated for those who opted for accommodations. If friends want to stay together it is requested to make sure that at least one of you fills the form, else rooms will be allotted randomly.' },
]
