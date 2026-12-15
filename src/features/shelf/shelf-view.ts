export type ShelfViewMode = "list" | "grid";
const key = "fitilho.shelf-view.v1";
export function readShelfView(): ShelfViewMode {
  try { return localStorage.getItem(key) === "grid" ? "grid" : "list"; } catch { return "list"; }
}
export function saveShelfView(mode: ShelfViewMode) {
  try { localStorage.setItem(key, mode); } catch { return; }
}
