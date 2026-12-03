export interface Welcome {
  title: string;
  sub: string;
}

const QUESTIONS = [
  "How can I help?",
  "What are we building?",
  "What's on your mind?",
  "Where should we start?",
  "Ask me anything.",
];

const NAMED_QUESTIONS = [
  "How can I help, {name}?",
  "What are we building, {name}?",
  "What's on your mind, {name}?",
  "Where should we start, {name}?",
  "{name}, what are we making?",
];

const GREETINGS = {
  morning: "Good morning",
  afternoon: "Good afternoon",
  evening: "Good evening",
  night: "Still up",
};

const SUBS = [
  "Ask anything, or start from an idea. Your chats stay in this browser.",
  "Pick a model, choose a personality, and go.",
  "Search the web, attach a file, or just talk it through.",
  "Nothing leaves this device unless you turn on web search.",
];

export function partOfDay(hour: number): keyof typeof GREETINGS {
  if (hour < 5) return "night";
  if (hour < 12) return "morning";
  if (hour < 18) return "afternoon";
  if (hour < 23) return "evening";
  return "night";
}

/**
 * Rotating hero copy. Every fourth line is a time-of-day greeting; the rest
 * cycle through questions, addressed to the user when they set a name.
 */
export function welcomeLines(name: string, index: number, now = new Date()): Welcome {
  const clean = name.trim().slice(0, 40);
  const slot = ((index % 5) + 5) % 5;

  let title: string;
  if (slot === 0) {
    const greeting = GREETINGS[partOfDay(now.getHours())];
    title = clean ? `${greeting}, ${clean}` : greeting;
  } else if (clean) {
    title = NAMED_QUESTIONS[slot % NAMED_QUESTIONS.length].replace("{name}", clean);
  } else {
    title = QUESTIONS[slot % QUESTIONS.length];
  }

  return { title, sub: SUBS[index % SUBS.length] };
}

export const WELCOME_ROTATION_MS = 9000;
