// Shared AI API layer (Supabase Edge Function, Deno)
// Keys stay server-side. Provider-agnostic: set AI_PROVIDER + AI_API_KEY + AI_MODEL as function secrets.
// Other apps call this with their own app key header later (x-app-key), rate-limited per app/org.
Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const provider = Deno.env.get('AI_PROVIDER') ?? 'none'
  const apiKey = Deno.env.get('AI_API_KEY')
  const model = Deno.env.get('AI_MODEL') ?? 'gpt-4o-mini'
  const { messages } = await req.json().catch(() => ({ messages: [] }))
  if (provider === 'none' || !apiKey) {
    return Response.json({ reply: 'AI not configured yet. Set AI_PROVIDER/AI_API_KEY/AI_MODEL as Edge Function secrets.', mock: true })
  }
  // OpenAI-compatible chat completions shape (works for OpenAI and many gateways; adapt base URL per provider)
  const base = Deno.env.get('AI_BASE_URL') ?? 'https://api.openai.com/v1'
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, messages }),
  })
  const data = await res.json()
  return Response.json({ reply: data?.choices?.[0]?.message?.content ?? 'No reply', usage: data?.usage ?? null })
})
