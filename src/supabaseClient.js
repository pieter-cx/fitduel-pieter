import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_KEY;

if (!url || !key) {
  console.error(
    "Supabase niet geconfigureerd. Zet VITE_SUPABASE_URL en VITE_SUPABASE_KEY in je .env (lokaal) en in Vercel."
  );
}

export const supabase = createClient(url, key);
