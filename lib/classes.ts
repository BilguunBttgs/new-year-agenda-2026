// Classes students can vote for in the class performance vote, with the classes.id rows (pinebaatars D1) that
// belong to each, so a student can't vote for their own class.
// ponytail: ids hard-coded for the 2026 party, the five classes that perform. Update if classes change.
// act: what the class performed, shown under its name so students know which one they're voting for.
export const VOTE_CLASSES = [
  { name: "5A", act: "Морин хуур", ids: ["51"] },
  { name: "5D", act: "Бичлэг + Төвшөө + Forrest Gump", ids: ["6IAX3YlyBodgvryRdiGMi"] },
  { name: "4E", act: "UKA + Moon Walk", ids: ["47"] },
  { name: "College Prep", act: "Netflix short movie + Бүжиг", ids: ["48"] },
  { name: "Teen Coding", act: "Дуу", ids: ["49"] },
];

/** Name of the vote class a classes.id belongs to, if any. */
export const voteClassOf = (classId: string | null) => VOTE_CLASSES.find((c) => classId && c.ids.includes(classId))?.name ?? null;
