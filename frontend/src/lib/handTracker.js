// MediaPipe hand tracking, loaded from public CDNs the first time it is needed.
// Each caller gets its own landmarker, because VIDEO mode needs increasing timestamps.
const MP_BUNDLE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";
const MP_WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const MP_MODEL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

let fileset = null;
let modulePromise = null;

async function loadModule() {
  if (!modulePromise) {
    modulePromise = import(/* @vite-ignore */ MP_BUNDLE).then(async (mod) => {
      fileset = await mod.FilesetResolver.forVisionTasks(MP_WASM);
      return mod;
    }).catch((err) => {
      modulePromise = null;
      throw err;
    });
  }
  return modulePromise;
}

export async function createHandLandmarker({ numHands = 2 } = {}) {
  let mod;
  try {
    mod = await loadModule();
  } catch (err) {
    throw new Error(`Hand tracking files could not be downloaded (${err?.message || "network error"}). Check your internet connection and try again.`);
  }
  const create = (delegate) => mod.HandLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MP_MODEL, delegate },
    runningMode: "VIDEO",
    numHands,
  });
  try {
    return await create("GPU");
  } catch {
    return create("CPU");
  }
}

// With two hands in view, take the one the tracker is surest about, so the choice does not
// flip from frame to frame. Returns the 21 landmarks or null.
export function bestHand(result) {
  const hands = result?.landmarks || [];
  if (!hands.length) return null;
  const scores = result.handedness || result.handednesses || [];
  let best = 0, bestScore = -1;
  hands.forEach((_, i) => {
    const sc = scores[i]?.[0]?.score ?? 0;
    if (sc > bestScore) { best = i; bestScore = sc; }
  });
  return hands[best];
}
