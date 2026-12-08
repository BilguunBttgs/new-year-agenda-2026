// The evening's programme. One shake reveals the next item. `text` is an optional one-line description;
// `scene` swaps the people inside the globe for public/models/scene-<scene>.glb while that item is current.
export type AgendaItem = { time: string; title: string; text?: string; scene?: string };

export const AGENDA: AgendaItem[] = [
  { time: "17:00 – 18:00", title: "Welcome & Arrival" },
  { time: "18:00 – 18:10", title: "Opening Remarks" },
  { time: "18:10 – 18:40", title: "Icebreaker & Getting to Know Each Other", scene: "icebreaker" },
  { time: "18:40 – 19:20", title: "Class Performances", scene: "performance" },
  { time: "19:20 – 19:50", title: "Dinner & Lucky Draw", scene: "dinner" },
  { time: "19:50 – 20:00", title: "Pinecone Wrapped ’26", scene: "wrapped" },
  { time: "20:00 – 20:10", title: "Class Performance Awards", scene: "awards" },
  { time: "20:10 – 20:50", title: "Dately", scene: "dately" },
  { time: "20:50 – 21:00", title: "Artist Cili", scene: "cili" },
  { time: "21:00 – 21:40", title: "DJ Party", scene: "dj" },
];

export const EVENT = { date: "December 12, 17:00", venue: "Galleria UB, Third Floor · MG Steak House" };
