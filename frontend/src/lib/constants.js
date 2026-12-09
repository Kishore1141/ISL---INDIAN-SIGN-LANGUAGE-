// Output languages. Only English has a translation and speech backend in this build.
// The others are listed so the UI can be honest about what is not connected yet.
export const LANGUAGES = [
  { code: "en", label: "English", available: true },
  { code: "hi", label: "Hindi", available: false },
  { code: "te", label: "Telugu", available: false },
  { code: "ta", label: "Tamil", available: false },
  { code: "kn", label: "Kannada", available: false },
  { code: "ml", label: "Malayalam", available: false },
  { code: "bn", label: "Bengali", available: false },
  { code: "mr", label: "Marathi", available: false },
];

export const VOICES = ["English (US)", "English (India)", "English (UK)"];

export const SPEEDS = [0.75, 1, 1.25, 1.5];

export const COMMON_GLOSSES = [
  "ME", "YOU", "WANT", "GO", "TOMORROW", "TODAY", "DOCTOR", "MEDICINE", "PLEASE", "WHAT",
  "WHERE", "NOT", "FRIEND", "MY", "NAME", "FOOD", "WATER", "TRAIN", "HELP", "HOME",
];

export const EXAMPLE_GLOSSES = [
  "TOMORROW ME LUDHIANA GO",
  "MEDICINE WEAKNESS GIVE PLEASE",
  "TOMORROW KAVITA MEET ME",
  "LAB COAT MY HOME FORGOT",
  "ME HUNGRY APPLE EAT WANT",
];
