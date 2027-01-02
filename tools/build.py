"""Writes every page into public/. Change wording here, then run: npm run pages"""
import html, json, pathlib
OUT = pathlib.Path(__file__).parent.parent / 'public'
SITE = 'https://vantormastery.com'
COUNTRIES = json.loads((pathlib.Path(__file__).parent.parent / 'lib' / 'countries.json').read_text())
LIVE = True  # Change to False to hide every page from Google
IG = 'https://www.instagram.com/anton_boona'
MAIL = '<a href="mailto:contact@vantormastery.com">contact@vantormastery.com</a>'

C = {
 'strength': dict(name='Strength', label='Fitness &amp; Muay Thai', price='$200 AUD', often='One-off payment, lifetime access', alt='Anton beside a boxing ring in fight shorts and gloves', at='50% 30%', pic='50% 16%',
   title='Strength: gym and Muay Thai course', desc="My gym routines, how I train Muay Thai, and the fight gyms and coaches I rate.",
   lead="The routines that built my body, how I train Muay Thai, and the gyms and coaches I'd send a close friend to.",
   has=['My full gym routines', 'How I train Muay Thai, and how to start', 'The coaches and fight gyms I rate'],
   more="This is everything I know about getting strong, staying healthy and learning to fight. I've been to every place I recommend. If I don't rate it, it isn't in here.",
   topics=[('My full gym routines','Every session I do, with the exercises, sets and reps, and how I build them up over time.'),('How I got in shape','What I did from the start, what worked, and the daily health habits that keep me here.'),('My Muay Thai training',"How I learnt, how I train now, and how to begin if you've never thrown a kick."),('The best coaches and fight gyms',"The ones I've trained with in person, what each is best at, and who I'd send there."),('Hidden places worth the trip',"Small, niche spots around the world that I've been to myself and approve of."),('My tips and tricks','The small details in technique, training and recovery that made the biggest difference for me.')],
   end='Train the way I train', small='This is general fitness information. If you have an injury or health condition, check with your doctor before you start.', cta='Join the waitlist', href='/waitlist?course=strength', note="Not on sale yet. Join the waitlist and I'll email you when it opens."),
 'wealth': dict(name='Wealth', label='Business education (18+)', price='$250 AUD', often='One-off payment, lifetime access', alt='Anton in a pale dress shirt beside a desk', at='66% 20%', pic='50% 14%',
   title='Wealth: business course for adults', desc='What I did to build my income, step by step, and what I still do today. For adults 18 and over.',
   lead="What I did to build my income, what I still do today, and the order I'd do it in if I had to start again.",
   has=['Each stage I went through, in order', 'How I save, spend and decide', 'A plan you fit to your own skills and time'],
   more="I made my money young, and I'm still building on it. I wrote this for someone starting where I started, who wants to earn more and have a real say in how they live.",
   topics=[('Where I started',"What I had, what I didn't have, and the first move I made."),('What I did, step by step','Each stage in order, with the reasons behind it, so you can follow the path and not just the result.'),('What I still do today','How I earn now, how I spend my week, and what I keep putting time and money into.'),('My money habits',"How I save, spend and decide what's worth it."),("What I'd do differently",'The mistakes I made, so you can avoid them.'),('Your own plan','How to take my steps and fit them to your skills and your time.')],
   end='Start with the first step', small="This is general information about my own experience, not financial advice. Your results will depend on you and your situation, and I can't guarantee any income.", cta='Join the waitlist', href='/waitlist?course=wealth', note="Not on sale yet. Join the waitlist and I'll email you when it opens."),
 'mastery': dict(name='Mastery', label='Private mentorship', price='$1,000 AUD', often='Every month until you cancel', alt='Anton standing beside a silver car in an underground car park', at='35% 40%', pic='50% 12%',
   title='Mastery: 1:1 mentorship with Anton', desc='Private coaching with me in your training and your business. For adults 18 and over.',
   lead='I coach you one on one, in your training and in building your business.',
   has=['Private 1:1 coaching with me', 'A way to contact me directly', 'Everything in Strength and Wealth'],
   more="We start with where you are now and where you want to be. Then we build the plan together and I help you stick to it.",
   topics=[('1:1 coaching','Private sessions with me, focused only on you and your goals.'),('Direct contact','A way to reach me between sessions. We agree how and how often before you start.'),('My network','When it suits everyone involved, I may introduce you to people I know who can help.'),('Your physical training','Everything in Strength, plus my help fitting it to your body, your level and your week.'),('Your business','Everything in Wealth, plus my help working through the steps for your own work.'),('All my resources','The routines and tools I use myself, all in one place.')],
   end='Work with me directly', small="Coaching is general education based on my own experience. I don't give financial product advice, and I can't guarantee any income or result.", cta='Apply for Mastery', href='/apply', note="Applying is free. You pay nothing until your place is confirmed."),
}

URLS = []
def page(path, title, desc, body, cls='', og='/img/share.jpg?v=3', index=True, home=False, back=('/', 'Home'), pre=''):
    top = f'<a class="back" href="{back[0]}">&larr; {back[1]}</a>' if back else ''
    url = SITE + ('/' if path == 'index.html' else '/' + path[:-5])
    if index: URLS.append(url)
    robots = '' if LIVE and index else '<meta name="robots" content="noindex">\n'
    t = f'''<!doctype html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
{robots}<title>{title}</title>
<meta name="description" content="{html.escape(desc)}">
<meta name="theme-color" content="#141210">
<link rel="canonical" href="{url}">
<meta property="og:url" content="{url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="VANTOR">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{html.escape(desc)}">
<meta property="og:image" content="{SITE}{og}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/img/favicon.svg">
<link rel="apple-touch-icon" href="/img/touch-icon.png">
<link rel="preload" href="/fonts/bodoni-500.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/montserrat-400.woff2" as="font" type="font/woff2" crossorigin>
{pre}<link rel="stylesheet" href="/style.css">
</head>
<body{f' class="{cls}"' if cls else ''}>
<a class="skip" href="#main">Skip to content</a>
'''
    if not home: t += f'<header class="top">{top}<a class="home" href="/"><img src="/img/wordmark.svg" width="220" height="40" alt="VANTOR home"></a></header>\n'
    t += body + f'''
<footer><img src="/img/monogram.svg" width="52" height="52" alt=""><nav aria-label="Footer"><a href="{IG}">Instagram: @anton_boona</a><a href="mailto:contact@vantormastery.com">Email me</a><a href="/privacy">Privacy</a><a href="/unsubscribe">Unsubscribe</a></nav></footer>
<script src="/site.js" defer></script>
</body>
</html>
'''
    (OUT / path).write_text(t)

def pic(n, alt, at, eager=True):
    return f'<picture><source media="(max-width:800px)" srcset="/img/{n}-tall.webp?v=2"><img src="/img/{n}.webp?v=2" alt="{alt}" style="--at:{at}"{" fetchpriority=high" if eager else " loading=lazy"}></picture>'

cards = ''.join(f'''<a class="card" href="/{k}" data-course="{k}">{pic(k, c['alt'], c['at'])}
<video data-wide="/video/{k}.mp4" data-tall="/video/{k}-tall.mp4" muted playsinline preload="none" tabindex="-1" aria-hidden="true"></video>
<span class="in"><b>{c['name']}</b><span class="for">{c['label']}</span><span class="go">View</span></span></a>
''' for k, c in C.items())
offers = ''.join(f'''<div class="offer"><h3>{c['name']}</h3><p class="dim">{c['label']}</p><p class="price" data-price="{k}">{c['price']}</p><p class="small dim">{c['often']}</p>
<ul class="ticks">{''.join(f'<li>{x}</li>' for x in c['has'])}</ul>
<a class="btn" data-buy="{k}" href="{c['href']}" data-course="{k}" aria-label="{c['cta']}{'' if k == 'mastery' else ' for ' + c['name']}">{c['cta']}</a><a class="more" href="/{k}" >See what's in {c['name']}</a></div>
''' for k, c in C.items())
QA = [('When do the courses open?', "I haven't set a date yet. Join the waitlist and I'll email you when the course you picked opens. Joining is free, and it doesn't commit you to buying anything."),
 ('Do I need any experience?', "No. Strength covers how to begin if you've never thrown a kick, and Wealth is written for someone at the start."),
 ('Who can join?', 'Wealth and Mastery are only for adults aged 18 and over. Strength is general fitness information, so check with your doctor first if you have an injury or health condition.'),
 ('Can I buy Mastery now?', "Mastery starts with an application. I read it myself, then we set up a call to talk through your goals. You pay nothing until your place is confirmed and you decide to go ahead."),
 ('Will I make money from Wealth?', "I can't promise that. I share what I did and what I'd do differently. What you get from it depends on you and your situation."),
 ('What about refunds and how long I get access?', "You pay once for Strength or Wealth and keep what you bought for life. New content I make later may be sold separately. I'll publish the refund policy in full before anything goes on sale. Your rights under Australian Consumer Law always apply."),
 ('How do I ask you something?', f'Email me at {MAIL}, or message me on Instagram at <a href="{IG}">@anton_boona</a>.')]
# data-before shows until that thing is on sale, then data-after takes its place (public/site.js swaps them)
LATER = {QA[0][0]: ('courses', 'How do I get a course?', 'Pick Strength or Wealth and pay once by card, Apple Pay or Google Pay. Your account opens as soon as you have paid.'),
 QA[3][0]: ('mastery', 'How do I join Mastery?', 'Fill in a short form, then pay for your first month. After that we set up your first call and get to work. It renews every month until you cancel, and you can cancel any time from your account.'),
 QA[5][0]: ('courses', QA[5][0], 'You pay once for Strength or Wealth and keep what you bought for life. New content I make later may be sold separately. Read the <a href="/terms">terms</a> and <a href="/refunds">refund policy</a> before you pay. Your rights under Australian Consumer Law always apply.')}
ask = lambda q, a, flag='': f'<details{flag}><summary>{q}</summary><p>{a}</p></details>'
faq = ''.join(ask(q, a, f' data-before="{LATER[q][0]}"') + ask(*LATER[q][1:], f' data-after="{LATER[q][0]}" hidden') if q in LATER else ask(q, a) for q, a in QA)

page('index.html', 'VANTOR: Strength, Wealth and Mastery with Anton Boonaragorn', 'Courses in fitness, Muay Thai and business, and private mentorship, from Anton Boonaragorn.', f'''<main id="main">
<div class="hero" id="top"><header class="top"><a class="home" href="/"><img src="/img/wordmark.svg" width="220" height="40" alt="VANTOR home"></a></header>
<div class="say"><h1><span>Build your physique.</span> <span>Build your income.</span> <span>Master yourself.</span></h1><p>Courses and private mentorship with Anton Boonaragorn</p></div>
<div class="cards">
{cards}</div>
<div class="act"><button type="button" class="plain" id="clips" hidden>Pause clips</button><a class="btn" data-before="courses" href="/waitlist">Join the waitlist</a><a class="btn" data-after="courses" hidden href="#courses">Choose your course</a></div></div>
<section id="video" aria-label="Welcome video"><video data-wide="/video/intro.mp4" data-tall="/video/intro-tall.mp4" muted playsinline loop preload="none" aria-label="Anton training, driving and dressing for work, set to music. There is no speech."></video>
<div id="cover"><picture><source media="(max-aspect-ratio:4/5)" srcset="/img/intro-cover-tall.webp"><img src="/img/intro-cover.webp" alt="" loading="lazy"></picture><h2>Welcome to <img src="/img/wordmark.svg" width="640" height="116" alt="VANTOR"></h2></div>
<div class="controls"><button type="button" class="btn" id="play">Play video</button><button type="button" class="btn" id="sound" hidden>Turn sound on</button></div></section>
<section id="courses"><div class="inner"><h2>Choose where you start</h2><div class="offers">
{offers}</div></div></section>
<section style="padding-top:0"><div class="inner about"><img src="/img/anton.webp?v=3" alt="Anton standing beside a silver car in an underground car park" loading="lazy" width="1100" height="1292"><div><h2>I'm Anton</h2><p>VANTOR is where I share the routines, the steps and the people behind my health, my Muay Thai and my wealth.</p><p>I only teach what I've done myself, and I only recommend places I've been to.</p></div></div></section>
<section style="padding-top:0"><div class="inner"><h2>Questions</h2><div class="faq">{faq}</div></div></section>
<section class="band" data-before="courses"><h2>Hear first when it opens</h2><p>Pick your course and leave your email. It's free, and you can leave the list any time.</p><a class="btn" href="/waitlist">Join the waitlist</a></section>
<section class="band" data-after="courses" hidden><h2>Ready to start?</h2><p>Pick your course, pay once and start today.</p><a class="btn" href="#courses">Choose your course</a></section>
</main>''', home=True)

PHOTOS = '<div class="shots">' + ''.join(f'<img src="/img/train-{n}.webp" width="640" height="800" loading="lazy" alt="{a}">' for n, a in (('boxing', 'Anton throwing punches in white boxing gloves'), ('ring', 'Anton drinking water beside a boxing ring'), ('stretch', 'Anton stretching before training'))) + '</div>'
for k, c in C.items():
    others = ''.join(f'<a href="/{o}">{C[o]["name"]}</a>' for o in C if o != k)
    tag = '' if k == 'strength' else '<span class="tag">18+ only</span>'
    adult = {'strength': '', 'wealth': '<p class="intro">Wealth is only for adults aged 18 and over. You need to confirm your age to join.</p>', 'mastery': '<p class="intro">Mastery includes Wealth, so it is only for adults aged 18 and over. The full terms, including how the monthly payment renews and how you cancel, will be shown to you before you pay.</p>'}[k]
    page(f'{k}.html', f"{c['title']} | VANTOR", c['desc'], f'''<main id="main">
<div class="course"><div class="pic"><img src="/img/{k}.webp?v=2" alt="{c['alt']}" style="--at:{c['pic']}" fetchpriority="high"></div>
<div class="what"><p class="dim">{c['label']}</p><h1>{c['name']}</h1><p class="lead">{c['lead']}</p>
<p class="buy"><span class="price" data-price="{k}">{c['price']}</span><span class="dim">{c['often']}</span>{tag}</p>
<a class="btn" data-buy="{k}" href="{c['href']}">{c['cta']}</a><p class="note small dim" data-note="{k}">{c['note']}</p></div></div>
<section><div class="inner"><h2>{'What you get' if k == 'mastery' else "What's inside"}</h2><p class="intro">{c['more']}</p>{adult}
<div class="topics">{''.join(f'<div><h3>{a}</h3><p>{b}</p></div>' for a, b in c['topics'])}</div>{PHOTOS if k == 'strength' else ''}</div></section>
<section class="band"><h2>{c['end']}</h2><p><span data-price="{k}">{c['price']}</span>. {c['often']}.</p><a class="btn" data-buy="{k}" href="{c['href']}">{c['cta']}</a><p class="small dim">{c['small']}</p></section>
<nav class="others" aria-label="Other courses"><span>Also from me</span>{others}</nav>
</main>
<div class="sticky"><p><b data-price="{k}">{c['price']}</b><span>{c['often'].split(',')[0]}</span></p><a class="btn" data-buy="{k}" href="{c['href']}">{c['cta']}</a></div>''', cls='has-sticky', og=f'/img/share-{k}.jpg', back=('/#courses', 'Courses'))

TRAP = '<div class="trap" aria-hidden="true"><label>Leave this empty <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>'
NOJS = '<noscript><p class="wrong">This form needs JavaScript. Please turn it on, or message me on Instagram.</p></noscript>'
def inp(name, label, kind='text', hint='', auto='', need=True, mx=120):
    h = f' <span class="hint" id="{name}-hint">{hint}</span>' if hint else ''
    tag = f'<textarea id="{name}" name="{name}" maxlength="{mx}"{" required" if need else ""}></textarea>' if kind == 'area' else f'<input id="{name}" name="{name}" type="{'text' if kind == 'number' else kind}"{' inputmode="numeric"' if kind == 'number' else ''} maxlength="{mx}"{f" autocomplete={auto}" if auto else ""}{" required" if need else ""}>'
    return f'<div class="field"><label class="t" for="{name}">{label}{h}</label>{tag}</div>'
CONSENT = '<div class="field"><label class="pick"><input type="checkbox" name="consent"><span>You can use these details to read my application, and call, message or email me about it.</span></label></div>'
adultrow = lambda extra='', text='I am 18 or over': f'<div class="field" id="adult-row"{extra}><label class="pick"><input type="checkbox" name="adult"><span>{text}</span></label></div>'

page('waitlist.html', 'Join the waitlist | VANTOR', "Leave your email and I'll tell you when your course opens.", f'''<main id="main" class="page"><h1>Join the waitlist</h1><p>Leave your email and I'll tell you when your course opens. It's free and there's nothing to pay now.</p>
<form data-send="/api/waitlist" novalidate>{NOJS}{TRAP}
<fieldset class="field"><legend>Which course?</legend>
<label class="pick"><input type="radio" name="course" value="strength"><span>Strength <span class="hint">Fitness &amp; Muay Thai, <span data-price="strength">$200 AUD</span></span></span></label>
<label class="pick"><input type="radio" name="course" value="wealth"><span>Wealth <span class="hint">Business education for adults, <span data-price="wealth">$250 AUD</span></span></span></label>
<label class="pick"><input type="radio" name="course" value="both"><span>Both</span></label></fieldset>
{inp('email', 'Email', 'email', auto='email', mx=254)}
{inp('name', 'First name (optional)', auto='given-name', need=False, mx=80)}
{adultrow(' data-when="wealth" hidden', "I am 18 or over <span class='hint'>Wealth is for adults only</span>")}
<div class="field"><label class="pick"><input type="checkbox" name="marketing"><span>Also send me training and business tips and offers from VANTOR. <span class="hint">Optional</span></span></label></div>
<button class="btn" type="submit">Join the waitlist</button><p class="status wrong" role="alert"></p>
<p class="small dim">I only use your details for this. <a href="/privacy">How I look after them</a>. Want 1:1 mentorship? <a href="/apply">Apply for Mastery</a>.</p></form>
<div class="done" tabindex="-1" hidden><h2>You're on the list</h2><p>I'll email you when your course opens. There's nothing else to do.</p><p><a href="/">Back to the home page</a></p></div></main>''')

page('apply.html', 'Apply for Mastery | VANTOR', 'Apply for private mentorship with Anton Boonaragorn.', f'''<main id="main" class="page"><h1><span data-before="mastery">Apply for</span><span data-after="mastery" hidden>Join</span> Mastery</h1><p data-before="mastery">This is where it starts. I read every application myself, and applying is free.</p><p data-after="mastery" hidden>This is where it starts. Tell me about you, pay for your first month, and we get to work.</p><p class="dim"><span data-price="mastery">$1,000 AUD</span> a month<span data-before="mastery">. You pay nothing until your place is confirmed.</span><span data-after="mastery" hidden> until you cancel. You'll see everything before you pay.</span></p>
<form data-send="/api/apply" novalidate>{NOJS}{TRAP}
{inp('name', 'Your name', auto='name', mx=80)}{inp('email', 'Email', 'email', auto='email', mx=254)}
{inp('phone', 'Phone number', 'tel', 'Include your country code, such as +61', auto='tel', mx=30)}
<div class="field"><label class="t" for="country">Country</label><select id="country" name="country" autocomplete="country-name" required><option value="">Choose your country</option>{''.join(f'<option>{html.escape(c)}</option>' for c in ['Australia'] + [c for c in COUNTRIES if c != 'Australia'])}</select></div>
{inp('age', 'Age', 'number', 'Mastery is for adults aged 18 and over', mx=3)}
<fieldset class="field"><legend>What do you want help with?</legend>{''.join(f'<label class="pick"><input type="radio" name="help" value="{v}"><span>{t}</span></label>' for v, t in (('training', 'My training'), ('business', 'My business'), ('both', 'Both')))}</fieldset>
{inp('about', 'Tell us about you', 'area', "Where you are now, what you want to achieve and why you're ready. Please don't include medical, income or bank details.", mx=3000)}
{CONSENT}
<button class="btn" type="submit" data-pay="Continue to payment">Send my application</button><p class="status wrong" role="alert"></p><p class="small dim"><a href="/privacy">How I look after your details</a></p></form>
<div class="done" tabindex="-1" hidden><h2>You've taken a step in the right direction</h2><p>My team has your application. I'll read it myself, then we'll be in touch to set up your call.</p><p>I'm looking forward to working with you. Keep your phone close.</p><p class="small dim">There's nothing to pay until your place is confirmed.</p><p><a href="/">Back to the home page</a></p></div></main>''', back=('/mastery', 'Mastery'))

page('unsubscribe.html', 'Unsubscribe | VANTOR', 'Leave the VANTOR list.', index=False, body=f'''<main id="main" class="page"><h1>Unsubscribe</h1><p>Enter the email you signed up with and I'll stop emailing you.</p>
<form data-send="/api/unsubscribe" novalidate>{NOJS}{TRAP}{inp('email', 'Email', 'email', auto='email', mx=254)}
<div class="field"><label class="pick"><input type="checkbox" name="erase"><span>Delete everything you have about me too</span></label></div>
<button class="btn" type="submit">Unsubscribe</button><p class="status wrong" role="alert"></p></form>
<div class="done" tabindex="-1" hidden><h2>Done</h2><p>If that address was on my list, I won't email it again. If you asked me to delete your details, I'll do that too.</p><p><a href="/">Back to the home page</a></p></div></main>''')

page('privacy.html', 'Privacy | VANTOR', 'What VANTOR collects and why.', f'''<main id="main" class="page"><h1>Privacy</h1><p>VANTOR is run by Anton Boonaragorn. This covers the waitlist and Mastery applications. I'll update it before anything goes on sale.</p>
<h2>What I collect</h2><ul><li><strong>Waitlist:</strong> your email, your first name if you give it, the course you picked, and whether you said you're 18 or over and want tips and offers.</li><li><strong>Mastery applications:</strong> your name, email, phone number, country, age and answers.</li><li><strong>Emails from this website:</strong> which ones I sent you and when.</li><li><strong>Where you came from:</strong> if you followed a tagged link, such as one in a post, I save which post it was with your sign-up.</li><li><strong>Visits:</strong> I count page views and clicks, and which site or post they came from, without cookies. Your name, email and answers are never part of this.</li></ul>
<h2>Why</h2><ul><li>To tell you when your course opens.</li><li>To read your application, check you're 18 or over, and call, message or email you about it.</li><li>To send tips and offers, only if you ticked that box.</li></ul><p>I don't sell your details.</p>
<h2>Where it's kept</h2><p>The website and your details are hosted by Cloudflare, a US company. Sign-ups are kept in a private database set to its Oceania region. They can't be opened from the website without a password. Emails are sent through Spaceship, also a US company.</p>
<h2>Seeing, fixing or deleting it</h2><p>You can <a href="/unsubscribe">unsubscribe or ask me to delete everything</a> at any time. To see or fix what I have, or to make a complaint, email me at {MAIL}. If you're not happy with my answer, you can contact the Office of the Australian Information Commissioner at <a href="https://www.oaic.gov.au">oaic.gov.au</a>.</p>
<p>I keep your details until you ask me to delete them or I no longer need them for the reasons above.</p></main>''')

page('404.html', 'Page not found | VANTOR', 'This page does not exist.', index=False, body='<main id="main" class="page" data-lost><h1>This page isn\'t here</h1><p>The link may be old or mistyped.</p><p><a class="btn" href="/">Go to the home page</a></p></main>')
(OUT / 'robots.txt').write_text('User-agent: *\nAllow: /\nDisallow: /api/\n' + (f'Sitemap: {SITE}/sitemap.xml\n' if LIVE else ''))
(OUT / 'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + ''.join(f'<url><loc>{u}</loc></url>\n' for u in URLS) + '</urlset>\n')
# Safety settings for every page. The worker uses the same ones for the member area
H = {
 'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; media-src 'self' blob:; connect-src 'self'; form-action 'self' https://checkout.stripe.com https://billing.stripe.com; base-uri 'none'; frame-ancestors 'none'",
 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()', 'Strict-Transport-Security': 'max-age=31536000'}
(OUT.parent / 'worker' / 'headers.json').write_text(json.dumps(H, indent=1) + '\n')
block = lambda path, h: path + '\n' + ''.join(f'  {k}: {v}\n' for k, v in h.items())
(OUT / '_headers').write_text(block('/*', H | ({} if LIVE else {'X-Robots-Tag': 'noindex'})) + block('/fonts/*', {'Cache-Control': 'public, max-age=31536000, immutable'}) + block('/img/*', {'Cache-Control': 'public, max-age=86400'}) + block('/video/*', {'Cache-Control': 'public, max-age=86400'}))
(OUT / '_redirects').write_text('/soon /waitlist 302\n')
print('pages written')
