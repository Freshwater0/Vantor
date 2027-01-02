// The two emails people get after filling in a form. Each returns what send() needs, after the address.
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
    { steps: ['I read your application myself, start to finish.', "If it's a strong fit, we contact you to set up a call.", "On that call, we talk about your goals, what they'll take and whether we should work together."] },
    "You haven't been accepted yet, and there's nothing to pay now.", 'Mastery is for people who are ready to do the work. Get clear on what you want, and be ready to talk about it.', 'PS: Want to add something? Reply to this email.', 'Anton']];
}
