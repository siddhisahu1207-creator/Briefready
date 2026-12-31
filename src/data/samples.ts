import type { SampleRequest } from '../types';

/**
 * Curated test harness samples aligned directly with Slides 2, 6, and 10
 * ("Vague, detailed & contradictory test requests").
 */
export const SAMPLE_REQUESTS: SampleRequest[] = [
  {
    id: 'vague',
    label: 'Vague request',
    subtitle: 'Slide 2 & 6 example',
    title: 'Clothing Business Website',
    requestText:
      'Build a modern website for my clothing business quickly. It should look clean and professional so customers can check out our collections.',
    sampleFollowup:
      'Also add customer login and online payment with Stripe so shoppers can buy directly. Actually let us target June 15, 2027 for launch instead of quickly.',
  },
  {
    id: 'detailed',
    label: 'Detailed request',
    subtitle: 'Mostly defined scope',
    title: 'Maple Street Bakery Site',
    requestText:
      'We need a 4-page website for Maple Street Bakery: Home, Menu, About, and Contact with an inquiry form. No online payments or customer login are needed in phase one. We will provide all menu text, logo files, and bakery photos by May 10, 2027. Target launch date is May 30, 2027. Budget is $3,500 USD and includes two rounds of design revisions with final sign-off from the owner.',
    sampleFollowup:
      'Quick update: please add a Catering Request page to the site and change the launch date to June 12, 2027. Remove the About page since we will merge our story onto Home.',
  },
  {
    id: 'contradictory',
    label: 'Contradictory request',
    subtitle: 'Conflict stress test',
    title: 'Fitness Studio Portal',
    requestText:
      'I want a simple one-page website for my fitness studio with no login and no online payments. Please include separate pages for Class Schedule, Pricing, and Trainer Bios, plus member accounts so clients can sign in and pay via checkout. We must launch ASAP by Friday — actually maybe next month works if needed.',
    sampleFollowup:
      'To clarify, we do want online payments via Stripe and member accounts for class booking. Let us drop the Trainer Bios page for now and aim for launch in 6 weeks.',
  },
];
