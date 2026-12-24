import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const authorization = request.headers.get('Authorization');
  if (!authorization) return json({ error: 'Sign in is required for Telegram alerts.' }, 401);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN');
  if (!supabaseUrl || !supabaseAnonKey || !botToken) {
    console.error('Telegram alert function is missing required configuration.');
    return json({ error: 'Telegram alerts are not configured yet.' }, 503);
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) return json({ error: 'Invalid sign-in session.' }, 401);

  let payload: { chatId?: unknown; title?: unknown; message?: unknown };
  try {
    payload = await request.json();
  } catch {
    return json({ error: 'Invalid request body.' }, 400);
  }

  const message = typeof payload.message === 'string' ? payload.message.trim() : '';
  if (!message || message.length > 3500) {
    return json({ error: 'Invalid Telegram alert details.' }, 400);
  }

  // Only the authenticated user's verified server-side link is a valid destination.
  // A lookup error must never fall back to an arbitrary client-supplied chat ID.
  const { data: link, error: linkError } = await supabase
    .from('telegram_links')
    .select('chat_id, alerts_enabled')
    .eq('user_id', user.id)
    .maybeSingle();
  if (linkError) return json({ error: 'Telegram connection could not be verified.' }, 503);
  if (!link || !/^-?\d{1,20}$/.test(String(link.chat_id ?? ''))) {
    return json({ error: 'Telegram is not connected yet. Reconnect Telegram.' }, 400);
  }
  if (link.alerts_enabled !== true) return json({ delivered: false, suppressed: true });
  const chatId = String(link.chat_id);

  // Ensure there is only ONE '[SpendDesk Alert]' header at the very top.
  // Strip any leading titles (with or without markdown, brackets, or duplicates)
  let cleanMessage = message.trim();
  cleanMessage = cleanMessage.replace(/^(\*?\[?SpendDesk Alert\]?\*?\s*\n*)+/i, '').trim();
  const textToSend = `[SpendDesk Alert]\n${cleanMessage}`;

  const telegramResponse = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: textToSend }),
  });
  const telegramData = await telegramResponse.json();
  if (!telegramResponse.ok || !telegramData.ok) {
    console.error('Telegram send failed:', telegramResponse.status);
    return json({ error: 'Telegram could not deliver the alert. Start the bot first and check the chat ID.' }, 422);
  }

  return json({ delivered: true });
});
