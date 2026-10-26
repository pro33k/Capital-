import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm'

const SUPABASE_URL = 'https://uvxithfkjtjnialsmrse.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_JKO_sFPzDgG6v8a93qgr7A_U0r1sUPM';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
