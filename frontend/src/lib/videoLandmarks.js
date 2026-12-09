// Reads hand landmarks from an uploaded video file, in the browser, with the same MediaPipe tracker as the camera.
// Only the first ANALYSIS_SECONDS of the video are analysed.
import { bestHand, createHandLandmarker } from "./handTracker.js";

export const ANALYSIS_SECONDS = 5;

// onStage("opening" | "tracking", info) and onProgress({ done, total, hands }) let the page show what is really happening.
export async function landmarksFromVideoFile(file, { maxSeconds = ANALYSIS_SECONDS, sampleFps = 15, onStage, onProgress } = {}) {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.src = url;
  try {
    onStage?.("opening", {});
    await new Promise((resolve, reject) => {
      video.onloadedmetadata = resolve;
      video.onerror = () => reject(new Error("The video could not be opened. Use MP4 or WebM."));
    });
    const duration = video.duration || 0;
    if (!duration) throw new Error("The video has no readable length.");
    const window = Math.min(duration, maxSeconds);
    const count = Math.max(1, Math.floor(window * sampleFps));
    const info = { duration, window, total: count, width: video.videoWidth, height: video.videoHeight };
    onStage?.("loading-tracker", info);
    const landmarker = await createHandLandmarker({ numHands: 2 });
    onStage?.("tracking", info);
    const frames = [];
    let hands = 0;
    for (let i = 0; i < count; i++) {
      const t = (i / count) * window;
      await new Promise((resolve) => {
        video.onseeked = resolve;
        video.currentTime = t;
      });
      const result = landmarker.detectForVideo(video, i * (1000 / sampleFps));
      const hand = bestHand(result);
      if (hand) hands++;
      frames.push(hand ? hand.map((p) => [round(p.x), round(p.y), round(p.z)]) : null);
      onProgress?.({ done: i + 1, total: count, hands });
    }
    landmarker.close?.();
    return frames;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function round(v) { return Math.round(v * 10000) / 10000; }
