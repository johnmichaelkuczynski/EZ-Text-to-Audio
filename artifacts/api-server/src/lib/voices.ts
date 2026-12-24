const featured = [
  ["af_heart", "Heart (American, warm)"],
  ["af_bella", "Bella (American, bright)"],
  ["af_nicole", "Nicole (American, whispery)"],
  ["bf_emma", "Emma (British)"],
] as const;

const more = [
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
] as const;

export const voices = [
  ...featured.map(([id, name]) => ({ id, name, featured: true })),
  ...more.map(([id, name]) => ({ id, name, featured: false })),
].map((v) => ({ ...v, sampleUrl: `/api/voices/${v.id}/sample` }));
