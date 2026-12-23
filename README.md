# Trainingsplan

Statische Web-App für zwei Personen, Daten und Anmeldung über Supabase.

**In dieses Repository gehören keine persönlichen Daten.** Namen, Trainingsplan, Zielwerte und Einträge liegen nur in der Datenbank. Ein Secret Key gehört nie hierher.

- `app.js`: Plan-Logik, Ansichten, Rezepte. `store.js`: Anmeldung und Datenzugriff.
- `config.js`: Projektadresse und Publishable Key.
- `schema.sql`: Tabellen und Zugriffsregeln, einmal im SQL-Editor ausführen.

## Konten
Selbstregistrierung in Supabase ausschalten, beide Konten dort anlegen und dann freischalten:

    insert into public.members (user_id, person) select id, 'a' from auth.users where email = '…';
