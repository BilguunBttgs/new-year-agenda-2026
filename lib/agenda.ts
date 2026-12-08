// The evening's programme. One shake reveals the next item. `text` is an optional one-line description.
export type AgendaItem = { time: string; title: string; text?: string };

export const AGENDA: AgendaItem[] = [
  { time: "17:00 – 18:00", title: "Welcome & Arrival" },
  { time: "18:00 – 18:10", title: "Opening Remarks" },
  { time: "18:10 – 18:40", title: "Icebreaker & Getting to Know Each Other" },
  { time: "18:40 – 19:20", title: "Class Performances" },
  { time: "19:20 – 19:50", title: "Dinner & Lucky Draw" },
  { time: "19:50 – 20:00", title: "Pinecone Wrapped ’26" },
  { time: "20:00 – 20:10", title: "Class Performance Awards" },
  { time: "20:10 – 20:50", title: "Dately" },
  { time: "20:50 – 21:00", title: "Artist Cili" },
  { time: "21:00 – 21:40", title: "DJ Party" },
];

export const EVENT = { date: "December 12, 17:00", venue: "Galleria UB, Third Floor · MG Steak House" };
