// The two emails people get after filling in a form. Each returns what send() needs, after the address.
const hi = (name) => `Hi${name ? ` ${name.split(' ')[0]}` : ' there'},`;
const title = (c) => c[0].toUpperCase() + c.slice(1);
export function waitlistEmail(site, name, courses) {
  const names = courses.map(title).join(' and '), many = courses.length > 1;
  return [`You're on the ${names} waitlist`, [hi(name), `Thanks for joining the waitlist for ${names}. You're on the list, and there's nothing else you need to do.`, "Here's what happens next:",
    { steps: [`I'll email you as soon as ${many ? 'each course' : names} opens.`, "You'll see exactly what's inside and what it costs before you decide.", "If it's right for you, you can join then. There's nothing to pay now."] },
    'PS: Have a question before then? Just reply to this email.', 'Anton'], { label: many ? 'See the courses' : `See what's in ${names}`, url: many ? `${site}/#courses` : `${site}/${courses[0]}` }, `${site}/unsubscribe`];
}
export function applicationEmail(site, name) {
  return ['I have your Mastery application', [hi(name), "Thanks for applying for Mastery. I have your answers, and I read every application myself.", "Here's what happens next:",
    { steps: ["I'll read through your goals and where you are now.", "If it looks like a fit, I'll get in touch to set up a call.", "After that, you decide if you want to go ahead. There's nothing to pay now."] },
    "This email means I've received your application, not that you've been accepted yet.", 'PS: Want to add something? Just reply to this email.', 'Anton']];
}
