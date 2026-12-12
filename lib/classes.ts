// Classes students can vote for in the class performance vote, with the classes.id rows (pinebaatars D1) that
// belong to each, so a student can't vote for their own class.
// ponytail: ids hard-coded for the 2026 party, the five classes that perform. Update if classes change.
export const VOTE_CLASSES = [
  { name: "5A", ids: ["51"] },
  { name: "5D", ids: ["6IAX3YlyBodgvryRdiGMi"] },
  { name: "4E", ids: ["47"] },
  { name: "College Prep", ids: ["48"] },
  { name: "Teen Coding", ids: ["49"] },
];

/** Name of the vote class a classes.id belongs to, if any. */
export const voteClassOf = (classId: string | null) => VOTE_CLASSES.find((c) => classId && c.ids.includes(classId))?.name ?? null;
