export async function onRequestGet({ env }) { return Response.json({ ok:true, aiConfigured:Boolean(env.GEMINI_API_KEY) }); }
