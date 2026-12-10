// Classes students can vote for in the class performance vote, with the classes.id rows (pinebaatars D1) that
// belong to each, so a student can't vote for their own class.
// ponytail: ids hard-coded for the 2026 party; "Hop" = HOP2A + HOP2B. Update if classes change.
export const VOTE_CLASSES = [
  { name: "4E", ids: ["47"] },
  { name: "4D", ids: ["45"] },
  { name: "5A", ids: ["51"] },
  { name: "5B", ids: ["50"] },
  { name: "5C", ids: ["52"] },
  { name: "5D", ids: ["6IAX3YlyBodgvryRdiGMi"] },
  { name: "5E", ids: ["HaVTMe0rl74H7s5YXTwmA"] },
  { name: "Hop", ids: ["10", "11"] },
  { name: "Advanced Hop", ids: ["46"] },
];

/** Name of the vote class a classes.id belongs to, if any. */
export const voteClassOf = (classId: string | null) => VOTE_CLASSES.find((c) => classId && c.ids.includes(classId))?.name ?? null;
