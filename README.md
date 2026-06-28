# FitDuel

Sportcompetitie-app voor Pieter en Nada. Vite + React + Supabase, installeerbaar als PWA.

## Lokaal draaien
1. `npm install`
2. Kopieer `.env.example` naar `.env` en vul je Supabase-gegevens in:
   - `VITE_SUPABASE_URL` = je project-URL
   - `VITE_SUPABASE_KEY` = je publishable key (sb_publishable_...)
3. `npm run dev`

## Database (eenmalig in Supabase SQL Editor)
De tabel `entries` is al aangemaakt. Schema staat in `supabase.sql`.

## Deployen naar Vercel
1. Push deze map naar een GitHub-repo.
2. Vercel: New Project, importeer de repo (Vite wordt herkend).
3. Zet onder Environment Variables: `VITE_SUPABASE_URL` en `VITE_SUPABASE_KEY`.
4. Deploy. Open de URL op je telefoon en kies "Zet op beginscherm".

## Login
Gebruikersnaam is je voornaam (pieter of nada), code is 2027.
