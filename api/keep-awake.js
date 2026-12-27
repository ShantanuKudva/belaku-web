// Supabase pauses a free project that has had little use for seven days, and only its owner can start it again. So Vercel
// calls this a few times a day (vercel.json, "crons"), and it asks the waitlist for an answer. It asks to take off an
// empty address, which no row can have (apps/story/signups.sql), so it reaches the table and changes nothing.
// The address and the public key are the page's own, from the project's environment (apps/story/.env.example).

export async function GET() {
  const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_KEY: key } = process.env;
  let ok = false;
  try {
    const r = await fetch(`${url}/rest/v1/rpc/leave_waitlist`, { method: 'POST', headers: { apikey: key ?? '', 'content-type': 'application/json' }, body: '{"email":""}', signal: AbortSignal.timeout(8000) });
    ok = r.ok;
  } catch {
    // Answered below as asleep.
  }
  return new Response(ok ? 'awake' : 'asleep', { status: ok ? 200 : 503, headers: { 'cache-control': 'no-store' } });
}
