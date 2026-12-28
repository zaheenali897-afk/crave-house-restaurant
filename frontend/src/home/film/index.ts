import wideMarks from "./wide/marks.json";
import tallMarks from "./tall/marks.json";

/* Rendered with tools/render_film.py. Every frame gets its own fingerprinted address, so browsers keep them for good. */
const wide = import.meta.glob<string>("./wide/*.webp", { eager: true, query: "?url", import: "default" });
const tall = import.meta.glob<string>("./tall/*.webp", { eager: true, query: "?url", import: "default" });
const inOrder = (files: Record<string, string>) => Object.keys(files).sort().map((name) => files[name]);

export type Cut = { width: number; height: number; frames: string[]; marks: number[][] };
export const WIDE_CUT: Cut = { width: 1440, height: 810, frames: inOrder(wide), marks: wideMarks.layers };
export const TALL_CUT: Cut = { width: 720, height: 1200, frames: inOrder(tall), marks: tallMarks.layers };
export const TALL = "(max-aspect-ratio: 1/1)";
