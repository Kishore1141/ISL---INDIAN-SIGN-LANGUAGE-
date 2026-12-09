// Thin client for the Flask API. Every call returns parsed JSON or throws an Error with a readable message.
// The single-file build (VITE_STANDALONE) uses the in-browser engine in ../engine instead.
import { ApiError } from "./errors.js";
import { localApi } from "../engine/local.js";
export { ApiError };

async function request(path, options = {}) {
  let res;
  try {
    const isJSON = typeof options.body === "string";
    res = await fetch(path, {
      ...options,
      headers: { ...(isJSON ? { "Content-Type": "application/json" } : {}), ...(options.headers || {}) },
    });
  } catch (networkError) {
    throw new ApiError(
      import.meta.env.VITE_STANDALONE
        ? "This single-file copy has no server, so translation, speech and history are off. Run python app.py for the full app."
        : "Cannot reach the ISL-Voice server. Start it with python app.py, then reload.",
      0,
    );
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status, data);
  }
  return data;
}

const serverApi = {
  health: () => request("/api/health"),
  vocab: () => request("/api/vocab"),
  metrics: () => request("/api/metrics"),
  videos: () => request("/api/videos"),
  translate: (payload) => request("/api/translate", { method: "POST", body: JSON.stringify(payload) }),
  speech: (payload) => request("/api/speech", { method: "POST", body: JSON.stringify(payload) }),
  // Accepts a FormData upload (video file) or a JSON object (landmark sequence).
  recognize: (payload) => request("/api/recognize", {
    method: "POST",
    body: payload instanceof FormData ? payload : JSON.stringify(payload),
  }),
  history: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== "" && v != null)).toString();
    return request(`/api/history${qs ? `?${qs}` : ""}`);
  },
  saveHistory: (item) => request("/api/history", { method: "POST", body: JSON.stringify(item) }),
  deleteHistory: (id) => request(`/api/history/${id}`, { method: "DELETE" }),
  clearHistory: () => request("/api/history", { method: "DELETE" }),
  exportUrl: (format) => `/api/history/export?format=${format}`,
};

export const api = import.meta.env.VITE_STANDALONE ? localApi : serverApi;
