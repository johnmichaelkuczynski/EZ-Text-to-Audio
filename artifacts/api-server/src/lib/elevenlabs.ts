const MODEL = "eleven_multilingual_v2";

export type Voice = {
  id: string;
  name: string;
  gender: "female" | "male" | "neutral";
  featured: boolean;
  sampleUrl: string;
  previewUrl?: string;
};

type ApiVoice = {
  voice_id: string;
  name: string;
  category?: string;
  labels?: { gender?: string; accent?: string };
  preview_url?: string;
};

// Voices the account added or made show first. ElevenLabs' stock ("premade")
// voices sit behind "More voices".
const OWN = new Set(["generated", "cloned"]);

async function request(route: string, init?: { method: string; body: string }) {
  const key = process.env["ELEVENLABS_API_KEY"];
  if (!key) throw new Error("The ElevenLabs API key is missing.");
  const response = await fetch(`https://api.elevenlabs.io${route}`, {
    method: init?.method ?? "GET",
    headers: { "xi-api-key": key, ...(init && { "content-type": "application/json" }) },
    body: init?.body,
  });
  if (!response.ok) {
    const body = await response.text();
    let message = body;
    try {
      const { detail } = JSON.parse(body);
      message = detail?.message ?? (typeof detail === "string" ? detail : body);
    } catch {
      // Not JSON; keep the raw body.
    }
    throw new Error(`ElevenLabs error ${response.status}: ${message}`);
  }
  return response;
}

function toVoice(v: ApiVoice): Voice {
  const own = OWN.has(v.category ?? "");
  const [first, ...rest] = own ? [v.name] : v.name.split(" - ");
  const accent = v.labels?.accent;
  const detail = [accent && accent !== "standard" ? accent : "", rest.join(" - ").trim()]
    .filter(Boolean)
    .join(", ")
    .replace(/[()]/g, "");
  const name = first!.trim();
  const gender = v.labels?.gender;
  return {
    id: v.voice_id,
    name: detail ? `${name} (${detail[0]!.toUpperCase()}${detail.slice(1)})` : name,
    gender: gender === "female" || gender === "male" ? gender : "neutral",
    featured: v.category !== "premade",
    sampleUrl: `/api/voices/${v.voice_id}/sample`,
    previewUrl: v.preview_url,
  };
}

let cache: { at: number; voices: Voice[] } | null = null;

export async function listVoices(): Promise<Voice[]> {
  if (cache && Date.now() - cache.at < 5 * 60_000) return cache.voices;
  const all: ApiVoice[] = [];
  let token = "";
  do {
    const page = (await (
      await request(`/v2/voices?page_size=100${token && `&next_page_token=${encodeURIComponent(token)}`}`)
    ).json()) as { voices: ApiVoice[]; has_more?: boolean; next_page_token?: string };
    all.push(...page.voices);
    token = page.has_more ? (page.next_page_token ?? "") : "";
  } while (token);
  // Voices the account made itself, then the ones it added, then stock.
  const order = (v: ApiVoice) => (OWN.has(v.category ?? "") ? 0 : v.category === "premade" ? 2 : 1);
  const voices = all.sort((a, b) => order(a) - order(b)).map(toVoice);
  cache = { at: Date.now(), voices };
  return voices;
}

export async function findVoice(id: string) {
  return (await listVoices()).find((v) => v.id === id);
}

/** Speaks the text exactly as given, at normal speed. Returns MP3 bytes. */
export async function speak(voiceId: string, text: string): Promise<Buffer> {
  const response = await request(
    `/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
    { method: "POST", body: JSON.stringify({ text, model_id: MODEL }) },
  );
  return Buffer.from(await response.arrayBuffer());
}
