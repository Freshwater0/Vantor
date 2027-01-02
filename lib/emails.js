// The emails people get after filling in a form or paying. Each returns what send() needs, after the address.
const hi = (name) => `Hi${name ? ` ${name.split(' ')[0]}` : ' there'},`;
const title = (c) => c[0].toUpperCase() + c.slice(1);
const STEP = { title: "You've taken a step in the right direction." };
const DRIVE = { strength: ['Plenty of people talk about getting stronger. You just did something about it.', 'Until then, keep training, stay consistent and be ready.'],
  wealth: ['Plenty of people talk about building something of their own. You just did something about it.', 'Until then, stay focused, stay consistent and be ready.'],
  both: ['Plenty of people talk about changing their life. You just did something about it.', 'Until then, stay focused, stay consistent and be ready.'] };
export function waitlistEmail(site, name, courses) {
  const names = courses.map(title).join(' and '), many = courses.length > 1; const [open, close] = DRIVE[many ? 'both' : courses[0]];
  return [`You're on the ${names} waitlist`, [STEP, hi(name), open, `My team has saved your place on the waitlist for ${names}. Here's what happens next:`,
    { steps: [`We email you as soon as ${many ? 'each course' : names} opens.`, "You see exactly what's inside before you pay a cent.", 'You make the call. Then we get to work.'] },
    `${close}`, 'PS: Got a question? Reply to this email.', 'Anton'], { label: many ? 'See the courses' : `See what's in ${names}`, url: many ? `${site}/#courses` : `${site}/${courses[0]}` }, `${site}/unsubscribe`];
}
export function applicationEmail(site, name) {
  return ['We have your Mastery application', [STEP, hi(name), 'My team has received your application for Mastery.', 'It takes honesty to look at where you are and say where you want to be. Most people never do it. You just did.', "Here's what happens next:",
    { steps: ['I read your application myself, start to finish.', 'We contact you to set up your call and talk through your goals.', 'We confirm your place, map out your plan and get to work.'] },
    "I'm looking forward to working with you. Keep your phone close, and be ready to talk about where you want to go.", "There's nothing to pay until your place is confirmed.", 'PS: Want to add something? Reply to this email.', 'Anton']];
}
/** They filled in the Mastery form and were sent on to pay */
export const unpaidEmail = (name, price, link) => ['Your place in Mastery: one step left', [STEP, hi(name), "My team has your details for Mastery. You've told me where you want to go, and that's where every real change starts.", "If you've already paid, you're in, and your welcome email has the next steps.", `If you haven't, use the button below to finish joining. Mastery is ${price}, charged when you join and then every month until you cancel. Your link lasts 14 days.`, "I'm looking forward to working with you.", 'PS: Got a question first? Reply to this email.', 'Anton'], { label: 'Finish joining Mastery', url: link }];

const WIN = { strength: ["You're in. Let's get to work.", 'Most people wait for the right time to start. You just started.', 'Show up, put in the rounds and keep going. That is how strength is built.'],
  wealth: ["You're in. Let's get to work.", 'Most people talk about building something of their own. You just backed yourself to do it.', 'Take it one step at a time, do the work and keep going. That is how it gets built.'] };
/** The welcome after someone pays. `button` is where they choose a password or log in */
export function boughtEmail(product, { name, price, fresh, booking }, button) {
  const first = fresh ? 'Choose a password with the button below. The link works once and lasts 3 days.' : 'Log in with your usual password.';
  if (product === 'mastery') return ['Welcome to Mastery', [{ title: 'Welcome to Mastery. We start now.' }, hi(name), "Your payment is through and your place is confirmed. You backed yourself, and now you've got me in your corner.", "Here's what happens next:",
    { steps: [first, booking ? 'Book your first call from your account.' : 'We contact you to set up your first call. Keep your phone close.', 'We map out your plan, and we get to work.'] },
    "I'm looking forward to working with you. Come to that first call ready to talk about exactly where you want to go.",
    `Mastery is ${price}, charged today and then every month until you cancel. Strength and Wealth are included while you're a member. You can change your card or cancel at any time from your account. Stripe sends your receipt.`, 'PS: Got a question? Reply to this email.', 'Anton'], button];
  const [headline, open, close] = WIN[product]; const course = title(product);
  return [`You're in: ${course}`, [{ title: headline }, hi(name), open, `Your payment is through and ${course} is open now. Here's how to start:`,
    { steps: [first, `Open ${course} and start with the first lesson.`, 'Put it into practice this week, then come back for the next one.'] },
    close, `You have lifetime access to everything in ${course} today. New courses and extra content I make later may be sold separately. Stripe sends your receipt.`, 'PS: Got a question? Reply to this email.', 'Anton'], button];
}
