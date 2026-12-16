// オーダー表（手書きのメンバー表）の写真を読み取り、打順・守備位置・背番号・名前を返す
// 呼べるのは、どこかのチームで「記録・編集」ができるアカウントだけ。
// 必要な秘密の値：ANTHROPIC_API_KEY（Supabase の Edge Function Secrets に登録する）
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const MAX_B64 = 3_000_000; // 写真はアプリ側で縮めてから送る（約2MBまで）
const MEDIA = ["image/jpeg", "image/png", "image/webp"];

const ROW = {
  type: "object",
  additionalProperties: false,
  required: ["order", "pos", "no", "name", "roster", "unsure"],
  properties: {
    order: { type: "integer", description: "打順 1-9。控えや不明は 0" },
    pos: { type: "integer", description: "守備位置 1=投 2=捕 3=一 4=二 5=三 6=遊 7=左 8=中 9=右。読めなければ 0" },
    no: { type: "string", description: "背番号。数字だけ。0 と 00 は区別して書かれたとおりに。読めなければ空" },
    name: { type: "string", description: "書かれている名前をそのまま。読めなければ空" },
    roster: { type: "string", description: "登録選手一覧の中で同じ人だと判断できたときの k（r1 など）。一覧がない・判断できないときは空" },
    unsure: { type: "boolean", description: "文字がかすれている・二通りに読めるなど、自信がないとき true" },
  },
};
const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["team", "starters", "bench", "note"],
  properties: {
    team: { type: "string", description: "用紙に書かれたチーム名。なければ空" },
    starters: { type: "array", items: ROW, description: "先発メンバー。打順の順に" },
    bench: { type: "array", items: ROW, description: "控え選手（order は 0）" },
    note: { type: "string", description: "オーダー表が写っていない、2チーム分写っている等、使う人に伝えることがあれば短い日本語で。なければ空" },
  },
};

const SYSTEM = `あなたは少年野球・草野球のオーダー表（メンバー表・オーダー用紙）を読み取る係です。
写真は試合前にスマホで撮ったもので、多くは手書きです。用紙の形式はチームや大会ごとに違います。
- 打順（1〜9番）ごとに、守備位置・背番号・名前を読み取ってください。控え（補欠）の欄があれば bench に入れます。
- 守備位置は数字（1〜9）でも漢字（投・捕・一・二・三・遊・左・中・右）でも、英字（P・C・1B・2B・3B・SS・LF・CF・RF）でも、1〜9 の数字に直します。
- 背番号は書かれたとおりに。0 と 00 は別の番号です。
- 名前は読めたとおりに書き、推測で別の名前に直さないでください。苗字だけならそのままで構いません。
- 登録選手の一覧が渡されたときは、背番号と名前（漢字・ひらがな・カタカナの違い、苗字だけの記入を含む）から同じ人だと判断できる場合だけ roster にその k を入れます。迷ったら空にして unsure を true にします。
- 読めない字を作らないでください。読めない項目は空（数字は 0）にして unsure を true にします。
- DH（指名打者）がある場合、DH の選手は pos を 0 にし、note に「DHあり」と書きます。`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  // だれが呼んだか：ログイン中で、どこかのチームの編集者であること
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "AUTH" }, 401);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: u, error: ue } = await admin.auth.getUser(token);
  if (ue || !u?.user) return json({ error: "AUTH" }, 401);
  const { data: mem } = await admin.from("memberships").select("role").eq("user_id", u.user.id).in("role", ["admin", "editor"]).limit(1);
  if (!mem || !mem.length) return json({ error: "FORBIDDEN" }, 403);

  let body: { image?: string; media?: string; side?: string; roster?: { k: string; no: string; name: string }[] };
  try { body = await req.json(); } catch { return json({ error: "BAD_REQUEST" }, 400); }
  const image = String(body.image || "").replace(/^data:[^,]*,/, "");
  const media = MEDIA.includes(String(body.media)) ? String(body.media) : "image/jpeg";
  if (!image || image.length > MAX_B64) return json({ error: "IMAGE_SIZE" }, 400);
  const roster = (Array.isArray(body.roster) ? body.roster : []).slice(0, 80)
    .map((r) => ({ k: String(r.k).slice(0, 5), no: String(r.no ?? "").slice(0, 3), name: String(r.name ?? "").slice(0, 40) }));
  const side = body.side === "them" ? "them" : "us";

  const ask = side === "us" && roster.length
    ? "このオーダー表を読み取ってください。自チームの登録選手は次のとおりです（k, 背番号, 名前）：\n" + roster.map((r) => `${r.k}, ${r.no}, ${r.name}`).join("\n")
    : "このオーダー表を読み取ってください。相手チームのものなので、登録選手の一覧はありません（roster は空にしてください）。";

  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return json({ error: "NO_KEY" }, 500);
  const client = new Anthropic({ apiKey: key, maxRetries: 1, timeout: 55_000 });
  try {
    const res = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: media, data: image } }, { type: "text", text: ask }] }],
    } as never);
    // deno-lint-ignore no-explicit-any
    const r = res as any;
    if (r.stop_reason === "refusal") return json({ error: "REFUSED" }, 422);
    if (r.stop_reason === "max_tokens") return json({ error: "TOO_LONG" }, 422);
    // deno-lint-ignore no-explicit-any
    const text = (r.content || []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
    const out = JSON.parse(text);
    console.log(JSON.stringify({ ev: "read-order", side, n: out.starters?.length ?? 0, in: r.usage?.input_tokens, out: r.usage?.output_tokens }));
    return json(out);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ error: "BUSY" }, 429);
    if (e instanceof Anthropic.AuthenticationError) return json({ error: "NO_KEY" }, 500);
    if (e instanceof Anthropic.APIError) { console.error("anthropic", e.status, e.message); return json({ error: "AI_ERROR" }, 502); }
    console.error(e);
    return json({ error: "AI_ERROR" }, 502);
  }
});
