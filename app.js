const weekEl = document.getElementById("week");
const promptEl = document.getElementById("prompt");
const sendEl = document.getElementById("send");
const composerEl = document.getElementById("composer");
const threadEl = document.getElementById("thread");
const micEl = document.getElementById("mic");
const newChatEl = document.getElementById("newChat");

/* ---------- week strip ---------- */

const DAYS = ["M", "T", "W", "T", "F", "S", "S"];
const today = (new Date().getDay() + 6) % 7; // Monday-first index

DAYS.forEach((label, index) => {
  const day = document.createElement("span");
  day.className = "day";
  day.textContent = label;
  day.title = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][index];
  if (index < today) day.classList.add("is-done");
  if (index === today) day.classList.add("is-today");
  weekEl.append(day);
});

/* ---------- composer ---------- */

function autosize() {
  promptEl.style.height = "auto";
  promptEl.style.height = `${Math.min(promptEl.scrollHeight, 220)}px`;
}

function syncSendState() {
  sendEl.disabled = promptEl.value.trim().length === 0;
}

promptEl.addEventListener("input", () => {
  autosize();
  syncSendState();
});

promptEl.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    composerEl.requestSubmit();
  }
});

composerEl.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = promptEl.value.trim();
  if (!text) return;

  addMessage("user", text);
  promptEl.value = "";
  autosize();
  syncSendState();
  reply(text);
});

micEl.addEventListener("click", () => {
  const pressed = micEl.getAttribute("aria-pressed") === "true";
  micEl.setAttribute("aria-pressed", String(!pressed));
  micEl.setAttribute("aria-label", pressed ? "Use voice input" : "Stop voice input");
});

/* ---------- modes ---------- */

document.querySelectorAll(".mode").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".mode").forEach((other) => {
      const active = other === button;
      other.classList.toggle("is-active", active);
      other.setAttribute("aria-pressed", String(active));
    });
  });
});

document.getElementById("attach").addEventListener("click", () => promptEl.focus());

document.getElementById("tryPrompt").addEventListener("click", () => {
  promptEl.value = "Design a clean, responsive landing page for a small product studio.";
  autosize();
  syncSendState();
  promptEl.focus();
});

newChatEl.addEventListener("click", resetChat);

/* ---------- thread ---------- */

const mascotMarkup = `
  <div class="mascot" aria-hidden="true">
    <svg viewBox="0 0 32 32">
      <rect x="5" y="8" width="22" height="17" rx="5" fill="none" stroke="currentColor" stroke-width="1.8" />
      <path d="M16 4v4M11 25v3M21 25v3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
      <path d="M11.5 14.5l2.2 2.2M13.7 14.5l-2.2 2.2M18.3 14.5l2.2 2.2M20.5 14.5l-2.2 2.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
      <path d="M13 20.5c1.8 1.2 4.2 1.2 6 0" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
    </svg>
  </div>
`;

function addMessage(role, text) {
  document.body.classList.add("is-chatting");
  newChatEl.hidden = false;

  const row = document.createElement("div");
  row.className = `msg ${role}`;

  if (role === "assistant") {
    row.innerHTML = mascotMarkup;
  }

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.textContent = text;
  row.append(bubble);

  threadEl.append(row);
  threadEl.scrollTop = threadEl.scrollHeight;
  return row;
}

function resetChat() {
  threadEl.replaceChildren();
  document.body.classList.remove("is-chatting");
  newChatEl.hidden = true;
  promptEl.focus();
}

const replies = [
  "Here's a starting point: a single-column layout, one clear headline, and one primary action. Want me to sketch the sections next?",
  "I'd keep the palette dark and neutral, let type do the work, and hold spacing to a 4px scale. Should I draft the shape of the page?",
  "Good brief. I'd begin with the content outline, then build the layout around it so the structure stays honest.",
];

let replyIndex = 0;

function reply(userText) {
  const row = document.createElement("div");
  row.className = "msg assistant";
  row.innerHTML = mascotMarkup;

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>';
  row.append(bubble);
  threadEl.append(row);
  threadEl.scrollTop = threadEl.scrollHeight;

  const answer = `${replies[replyIndex++ % replies.length]}${userText.length > 60 ? "" : ""}`;

  window.setTimeout(() => {
    bubble.textContent = answer;
    threadEl.scrollTop = threadEl.scrollHeight;
  }, 900);
}

syncSendState();
promptEl.focus();
