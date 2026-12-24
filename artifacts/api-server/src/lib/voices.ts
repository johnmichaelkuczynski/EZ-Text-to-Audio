type Entry = readonly [id: string, name: string];

// Voice ids start with accent (a American, b British) then gender (f or m).
// The first list is shown straight away, the second behind "More voices".
const featured: Entry[] = [
  ["af_heart", "Heart (American, warm)"],
  ["af_bella", "Bella (American, bright)"],
  ["af_nicole", "Nicole (American, whispery)"],
  ["bf_emma", "Emma (British)"],
  ["am_michael", "Michael (American)"],
  ["am_fenrir", "Fenrir (American)"],
  ["am_puck", "Puck (American)"],
  ["bm_george", "George (British)"],
];

const more: Entry[] = [
  ["af_alloy", "Alloy (American)"],
  ["af_aoede", "Aoede (American)"],
  ["af_jessica", "Jessica (American)"],
  ["af_kore", "Kore (American)"],
  ["af_nova", "Nova (American)"],
  ["af_river", "River (American)"],
  ["af_sarah", "Sarah (American)"],
  ["af_sky", "Sky (American)"],
  ["bf_alice", "Alice (British)"],
  ["bf_isabella", "Isabella (British)"],
  ["bf_lily", "Lily (British)"],
  ["am_adam", "Adam (American)"],
  ["am_echo", "Echo (American)"],
  ["am_eric", "Eric (American)"],
  ["am_liam", "Liam (American)"],
  ["am_onyx", "Onyx (American)"],
  ["am_santa", "Santa (American)"],
  ["bm_daniel", "Daniel (British)"],
  ["bm_fable", "Fable (British)"],
  ["bm_lewis", "Lewis (British)"],
];

export const voices = [
  ...featured.map(([id, name]) => ({ id, name, featured: true })),
  ...more.map(([id, name]) => ({ id, name, featured: false })),
].map((v) => ({
  ...v,
  gender: v.id[1] === "m" ? ("male" as const) : ("female" as const),
  sampleUrl: `/api/voices/${v.id}/sample`,
}));
