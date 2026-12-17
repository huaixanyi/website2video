export type Job = {
  id: string;
  url: string;
  state: "queued" | "reading" | "rendering" | "ready" | "failed";
  progress: number;
  error: string | null;
};

export type Category = "tool" | "shop" | "editorial" | "general";
export type Layout =
  "brand" | "split" | "wide" | "close" | "headline" | "detail" | "kinetic";
export type Source =
  "name" | "domain" | "desc" | "text" | "paragraph" | "action" | "headline";
export type Evidence = { assetId: string; source: Source; quote: string };
export type Shot = {
  start: number;
  end: number;
  layout: Layout;
  assetId: string;
  text: string;
  evidence: Evidence;
  crop: { x: number; y: number; width: number; height: number };
  focus?: { x: number; y: number; width: number; height: number };
  panelTitle?: boolean;
  motion: "push" | "pull" | "still";
  transition: "fade" | "slide";
  reason: string;
};
export type Storyboard = {
  name: string;
  domain: string;
  category: Category;
  audience: string;
  value: string;
  valueEvidence: Evidence;
  language: "zh" | "en";
  track: "upbeat-120bpm" | "driving-128bpm" | "chill-96bpm";
  caption: string;
  copy: Evidence[];
  fps: 30;
  totalFrames: 720;
  posterFrame: number;
  scenes: Shot[];
};
export type Film = Storyboard & {
  dark: boolean;
  color: number[];
  slides: { id: string; src: string }[];
};
