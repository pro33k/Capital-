import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm'

// THIS MUST BE YOUR REAL PROJECT URL FROM THE SUPABASE DASHBOARD
const SUPABASE_URL = 'https://xyzabcdefghijklm.supabase.co';

// This is your publishable key, which looks correct!
const SUPABASE_ANON_KEY = 'sb_publishable_JKO_sFPzDgG6v8a93qgr7A_U0r1sUPM';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);