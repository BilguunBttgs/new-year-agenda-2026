import { GOAL } from "@/lib/game";

// The evening runs in stages, switched by the host on /admin. Students see only the current stage's page; their phones
// follow a switch by themselves. Letters (/resolution) stay open in every stage but the game.
export const STAGES = ["agenda", "meet", "vote"] as const;
export type Stage = (typeof STAGES)[number];
export const DEFAULT_STAGE: Stage = "agenda";
export const isStage = (value: unknown): value is Stage => STAGES.includes(value as Stage);

export const STAGE_PATH: Record<Stage, string> = { agenda: "/", meet: "/meet", vote: "/vote" };

/** label: the admin's switch; detail: what students get; moving: shown while a phone switches; scan: the big QR's title. */
export const STAGE_TEXT: Record<Stage, { label: string; detail: string; moving: string; scan: string }> = {
  agenda: { label: "Agenda", detail: "Snow globe, program and letters", moving: "Opening the agenda…", scan: "Scan to join" },
  meet: { label: "Meet game", detail: `Only the game: meet ${GOAL} friends`, moving: "Opening the game…", scan: "Scan to play" },
  vote: { label: "Vote", detail: "Best class performance and letters", moving: "Opening the vote…", scan: "Scan to vote" },
};

/** A student page. */
export type Page = Stage | "letters";
export const pageOpen = (page: Page, stage: Stage) => page === stage || (page === "letters" && stage !== "meet");
