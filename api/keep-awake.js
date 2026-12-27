// Supabase pauses a free project that has had little use for seven days, and only its owner can start it again. So Vercel
// calls this a few times a day (vercel.json, "crons"), and it asks the waitlist for an answer. It asks to take off an
// empty address, which no row can have (apps/story/signups.sql), so it reaches the table and changes nothing.
// The address and the public key are the page's own (apps/story/lib/signup.ts). A test holds them the same.
const API = 'https://mkhqerxrmkoxqkejnkza.supabase.co/rest/v1/rpc';
const KEY = 'set-in-the-environment';

export async function GET() {
  let ok = false;
  try {
    const r = await fetch(`${API}/leave_waitlist`, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: '{"email":""}', signal: AbortSignal.timeout(8000) });
    ok = r.ok;
  } catch {
    // Answered below as asleep.
  }
  return new Response(ok ? 'awake' : 'asleep', { status: ok ? 200 : 503, headers: { 'cache-control': 'no-store' } });
}
