export interface NetworkLink {
  id: string;
  name: string;
  description: string;
  url?: string;
  badge?: string;
}

export const NETWORK_HOME = "https://mathclass.uk";

export const NETWORK_LINKS: NetworkLink[] = [
  {
    id: "movies",
    name: "Movies & shows",
    description: "Stream anything, unblocked",
    url: "https://videos.mathclass.uk",
  },
  {
    id: "games",
    name: "Unblocked games",
    description: "1,450+ games at school",
    url: "https://games.mathclass.uk",
  },
  {
    id: "chat",
    name: "Chat",
    description: "Message anyone, anywhere",
    url: "https://chat.mathclass.uk",
  },
  {
    id: "ai",
    name: "AI chat",
    description: "Write, explain, humanize",
    url: "https://ai.mathclass.uk",
  },
  {
    id: "proxy",
    name: "Web proxy",
    description: "Greyout — still being built",
    badge: "Coming soon",
  },
  {
    id: "music",
    name: "Unblocked music",
    description: "Stream any track, unblocked",
    badge: "Coming soon",
  },
];
