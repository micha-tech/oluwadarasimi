export const auditPath = '/personal-audit';
export const registerPath = auditPath + '#register';
export const cohort = '2027-01';
export const welcomeAddress = {
  path: '/welcome',
  title: 'Welcome to My World',
  subtitle: 'An invitation to grow, become and make a difference.',
  opening: 'Behind every accomplishment is a story of opportunities, uncertainties, sacrifices, mistakes, relationships and lessons that have shaped the journey.',
  body: `I have a story too.

Before the engineer, entrepreneur, pastor, cinematographer, coach and mentor, there was a curious, adventurous and sometimes stubborn little boy, discovering life one experience at a time.

Today, that boy is still learning, still discovering and still becoming.

My name is Olayinka Oluwadarasimi, and I am delighted to welcome you to my world.

My experiences across engineering, entrepreneurship, ministry, creativity and human development have strengthened one fundamental conviction.

Everything we are, everything we possess and everything we have been privileged to become is a trust from God, carrying a responsibility to make life better for others.

This platform is an expression of that conviction.

Here, I share my experiences, insights, lessons and reflections on faith, purpose, leadership, relationships, career, entrepreneurship and personal development.

Through storytelling, coaching and mentorship, I hope to inspire you to discover your possibilities, challenge your limitations and take greater responsibility for the person you are becoming.

But before you explore further, permit me to ask you one question.

> If you continue to live exactly as you are living today, will you be proud of the person you will become ten years from now?

Perhaps it is time to pause, reflect, realign and become more intentional about your life.

There is still so much to discover, so much to develop and so much to contribute.

I am still on that journey myself, and it would be a privilege to share it with you.

Welcome to my world. Let us grow together.

Olayinka Oluwadarasimi`
};
export const auditTitle = 'January 2027 Personal Audit Coaching';
export const auditDescription = 'Review how you spent your year, choose up to three priorities and build a 90-day plan with Olayinka Oluwadara. Register interest for January 2027.';

export const turningPoints = `I studied Mechanical Engineering at the Federal University of Technology, Akure. My early experience with centrifugal pumps and motors gave me a starting point for Clamps Engineering Solutions Limited. As the business grew, we took on new work in pipelines, fire protection and water management.

Growth brought a question I still ask myself. If every decision has to come back to me, how much have I really built? I’ve had to learn when to give direction, when to teach and when to step aside.`;

export const faithAndValues = 'That question follows me into ministry, the studio and my conversations with young adults. My Christian faith shapes how I understand responsibility and what I choose to do with the opportunities God has given me.';

export const work = [
  ['Engineering and enterprise','Clamps Engineering','As Managing Director of Clamps Engineering Solutions Limited, I work with a team delivering pumping and water treatment solutions, HDPE pipelines, active fire protection and prepaid water metering. Here I share the decisions behind building that business.'],
  ['Film and sound','Educe Studios','I founded Educe Studios to tell stories through pictures and sound. From camera placement to the way a crew communicates during a live production, I’m interested in the work behind the moment an audience sees.'],
  ['Faith and relationships','The Shepherd’s Place','I serve as a pastor at RCCG The Shepherd’s Place in Ajao Estate, Lagos. Through ministry, relationship coaching and Olive Trybe, our singles community, I help young adults talk honestly about faith, choices, relationships and responsibility.']
];

export const birthdayNotePath = '/stories/a-birthday-note';
export const birthdayNoteTitle = 'A birthday note from me to you';
export const birthdayNoteOpening = 'Thank you for celebrating with me. As I’ve looked back over the chapters of my life, I’ve been thinking about the people who gave me their time, asked me difficult questions and trusted me with responsibility before I felt ready.';
export const birthdayNote = `${birthdayNoteOpening}

One way I want to honour them is to make time for others. That is why I’m opening this space and starting structured coaching in January. I hope you’ll find something here that helps you make a decision you’ve been putting off.

With gratitude,\nOlayinka Oluwadara`;

export const storyPath = '/stories/the-house-that-fear-helped-me-build';
export const storyTitle = 'The house that fear helped me build';
export const storyCopy = `I bought my first plot of land because I was afraid. I wanted to know that whatever happened, my family would have a roof over their heads. The land was far from the city. My plan was to work in town during the week and go home at weekends.

God eventually made it possible for me to afford homes in the city. But I still think about that first plan. In trying to give my family security, I was prepared to spend most of the week away from them.

> What are you trying to protect, and what might your plan cost the very people you’re doing it for?`;

export function birthdayWeek(date = new Date()) {
  const day = new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',dateStyle:'short'}).format(date);
  return day >= '2026-12-13' && day <= '2026-12-19';
}

export function launchSettings(env = process.env) {
  return {
    auditOpen: env.AUDIT_REGISTRATION_OPEN === '1',
    auditFormUrl: env.AUDIT_FORM_URL || '',
    auditPrivacy: env.AUDIT_PRIVACY_NOTICE || '',
    auditTerms: env.AUDIT_TERMS || '',
    auditNoticeVersion: env.AUDIT_NOTICE_VERSION || '',
    auditReplyTo: env.AUDIT_REPLY_TO || '',
    auditMentorship: env.AUDIT_MENTORSHIP_OPT_IN === '1',
    birthdayStory: env.BIRTHDAY_STORY_APPROVED === '1'
  };
}
