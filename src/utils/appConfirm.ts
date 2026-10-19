import { confirm as tauriConfirm } from "@tauri-apps/api/dialog";

function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI__" in window;
}

/** Tauri 内用系统原生确认框；浏览器 / 纯 Vite 预览仍用 window.confirm */
export async function appConfirm(message: string, title?: string): Promise<boolean> {
  if (isTauri()) {
    return tauriConfirm(message, {
      title: title ?? "Local Service Manager",
      type: "warning"
    });
  }
  return window.confirm(message);
}
