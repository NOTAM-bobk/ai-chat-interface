import type { Mode } from "../types";

function topicOf(prompt: string): string {
  const clean = prompt.replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "");
  if (!clean) return "this";
  return clean.length > 62 ? `${clean.slice(0, 59).trimEnd()}…` : clean;
}

function hash(text: string): number {
  let value = 0;
  for (let index = 0; index < text.length; index += 1) {
    value = (value * 31 + text.charCodeAt(index)) >>> 0;
  }
  return value;
}

type Template = (topic: string) => string;

const BUILD: Template[] = [
  (topic) =>
    `Here's the shape I'd start with for **${topic}**:\n\n1. **Outline the page** — one headline, one primary action, proof underneath.\n2. **Set the shell** — a centered column, generous whitespace, a single accent color.\n3. **Build the parts** — hero, features, closing call to action.\n\n\`\`\`css\n.shell {\n  width: min(100% - 40px, 720px);\n  margin-inline: auto;\n}\n\`\`\`\n\nWant me to start with the hero, or sketch the whole page first?`,
  (topic) =>
    `For **${topic}**, I'd keep the surface small:\n\n- One headline that says what it does\n- One primary button, repeated twice at most\n- A type scale of 16 / 20 / 32 / 44 with tight display tracking\n- A single accent, everything else neutral\n\nThe fastest path is a static page you can iterate on. Should I draft the copy first?`,
  (topic) =>
    `Quick read on **${topic}**: the design problem is hierarchy, not decoration.\n\nStart with a 12-column grid, a 4px spacing scale, and two font weights. Once those are set, the page mostly designs itself.\n\nI can write the markup and CSS for a first pass — do you want to start light or dark?`,
];

const PLAN: Template[] = [
  (topic) =>
    `A two-week plan for **${topic}**:\n\n1. **Days 1–2 — Define** the user, the promise, and the one metric that matters.\n2. **Days 3–6 — Build** the smallest version that can be shown to someone.\n3. **Days 7–9 — Test** with five people and fix only what blocks them.\n4. **Days 10–12 — Polish** copy, empty states, and the first-run path.\n5. **Days 13–14 — Ship** quietly, then announce.\n\nWant this as a checklist you can paste into an issue tracker?`,
  (topic) =>
    `For **${topic}**, I'd plan backwards from the ship date:\n\n- **Ship** — announcement copy, screenshot, short demo\n- **Week 2** — review, polish, fix blockers only\n- **Week 1** — build the core flow and one delightful detail\n- **Day 0** — write the one-sentence promise before anything else\n\nIf the promise doesn't fit in one sentence, the scope is still too big. Shall I tighten it?`,
  (topic) =>
    `Three risks worth naming up front for **${topic}**:\n\n1. **Scope** — every extra surface delays the first real user.\n2. **Clarity** — if the first screen needs explaining, it isn't done.\n3. **Feedback** — shipping without a way to hear from users wastes the launch.\n\nA simple plan: one week build, one week listen. Which of those risks worries you most?`,
];

const MISSION: Template[] = [
  (topic) =>
    `Mission brief — **${topic}**\n\n- **Goal:** a working, presentable result, not a perfect one.\n- **Constraints:** no new dependencies, no placeholder copy.\n- **Done when:** it runs locally and the main path is obvious to a stranger.\n\nWhere do you want me to start: the structure, the copy, or the visuals?`,
  (topic) =>
    `I'd run **${topic}** in three passes:\n\n1. **Recon** — list what already exists and what must change.\n2. **Build** — implement the shortest path through the main flow.\n3. **Verify** — run it, break it, fix what surfaces.\n\nI'll report back after each pass so nothing drifts. Ready to start with recon?`,
  (topic) =>
    `Treating **${topic}** as a mission, here's my checklist:\n\n- Map the current state and the target state\n- Identify the one blocking unknown\n- Build the smallest end-to-end slice\n- Test the happy path and the obvious failure\n- Hand over with notes on what's unfinished\n\nThe blocking unknown is the interesting part. What do you already know for certain?`,
];

const SKILLS: Template[] = [
  (topic) =>
    `For **${topic}** I'd reach for these skills:\n\n- **Frontend design** — type, spacing, hierarchy\n- **Copywriting** — say it in fewer words\n- **Accessibility** — keyboard paths and contrast\n- **Performance** — ship less, load faster\n\nWhich of those matters most for where you are right now?`,
  (topic) =>
    `The useful capabilities here for **${topic}**:\n\n- Turn a rough idea into a concrete outline\n- Write and refine interface copy\n- Draft components, styles, and small scripts\n- Review a change for edge cases\n\nTell me the outcome you want and I'll pick the shortest route to it.`,
  (topic) =>
    `I'd split **${topic}** into two kinds of work:\n\n**Thinking** — clarify the audience, the promise, and what to leave out.\n**Making** — build the page, write the words, test the details.\n\nMost projects stall by doing the making before the thinking. Want to spend ten minutes on the thinking first?`,
];

const FAST: Template[] = [
  (topic) => `Quick take on **${topic}**: start with the outline, then build the smallest version that works.\n\nWhat should the first screen do?`,
  (topic) => `For **${topic}**, one line: decide the single action you want, then remove everything that competes with it.\n\nWant a short checklist?`,
  (topic) => `Short answer on **${topic}**: ship the simplest version this week, then let real use decide what comes next.\n\nWhat's blocking you today?`,
];

const BANK: Record<Mode, Template[]> = { Build: BUILD, Plan: PLAN, Mission: MISSION, Skills: SKILLS };

export function generateReply(prompt: string, mode: Mode, modelId: string, attempt = 0): string {
  const topic = topicOf(prompt);
  const seed = hash(`${prompt}|${mode}`) + attempt;

  if (modelId === "fast") {
    return FAST[seed % FAST.length](topic);
  }

  const bank = BANK[mode];
  const index = modelId === "balanced" ? (seed + 1) % bank.length : seed % bank.length;
  return bank[index](topic);
}
