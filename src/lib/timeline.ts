// Timeline types shared by every topic; each topic imports its own src/projects/<slug>/data/timeline.json.
export type Word = {text: string; startFrame: number; endFrame: number; status: string};
export type Page = {text: string; startFrame: number; endFrame: number; words: Word[]};
export type Beat = {id: string; word: string; frame: number | null; status: string};
export type SfxEvent = {provenance?: {assetSha256: string; material?: string; materialEffect?: string; materialKind?: "recorded" | "stylized"; pan?: number; position?: {x:number; reason:string}; sourceSha256?: string}; duck?: boolean; peakFrame?: number; file: string; frame: number; volume: number; reason: string};
export type SceneData = {
  motion?: {duration: number; knots: [number, number][]};
  episodeFrames?: number;
  id: string;
  from: number;
  durationInFrames: number;
  audio: string;
  audioDurationInFrames: number;
  voiceStartFrame: number;
  audioSegments: {trimBefore: number; trimAfter: number | null; startFrame: number}[];
  beats: Beat[];
  pages: Page[];
  sfx: SfxEvent[];
};
export type Timeline = {fps: number; totalFrames: number; scenes: SceneData[]};

export const sceneById = (timeline: Timeline, id: string) => {
  const s = timeline.scenes.find((x) => x.id === id);
  if (!s) throw new Error(`Scene ${id} not in timeline`);
  return s;
};

/** Local frame of a named beat; throws if the beat is missing so errors are not silent. */
export const beat = (scene: SceneData, id: string) => {
  const b = scene.beats.find((x) => x.id === id);
  if (!b || b.frame === null) throw new Error(`Beat ${id} missing in ${scene.id}`);
  return b.frame;
};
