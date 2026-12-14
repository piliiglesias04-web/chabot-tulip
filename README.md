# chabot-tulip v2 — consultas sobre la base de vehículos (Next.js + Postgres + Gemini)

Reemplaza la app de Streamlit. La base (Excel PIM, ~17 mil filas) se carga en Postgres; el modelo traduce cada pregunta a un
SELECT de solo lectura y la base calcula el resultado exacto. Acceso con clave. Los datos NO viven en este repo.

## Variables de entorno (Vercel > Settings > Environment Variables)
Ver `.env.example`. Las claves se cargan siempre a mano en Vercel; nunca en el repo ni en el chat.

## Puesta en marcha
1. Crear un proyecto en Supabase (región más cercana) y ejecutar `db/setup.sql` en el SQL Editor (cambiar la clave del rol `lector`).
2. Copiar las cadenas de conexión: `DATABASE_URL` (principal, solo para cargar datos) y `DATABASE_URL_RO` (rol `lector`).
3. Importar este repo en Vercel y cargar las variables.
4. Entrar a `/admin` con `ADMIN_PASSWORD` y subir el Excel. Los usuarios entran a `/` con `CHAT_PASSWORD`.

## Seguridad
- Acceso con clave (cookie firmada, 7 días); el panel `/admin` exige clave de administrador.
- El SQL del modelo pasa por un validador (`lib/sqlguard.js`), corre en transacción READ ONLY con timeout de 5 s, con un rol que solo puede leer `vehiculos`, y se limita a 200 filas.
- Límite por IP y tope diario de consultas (`MAX_POR_DIA`).
- `.gitignore` bloquea `.xlsx`, `.csv` y `.env*`.

## Pruebas
`XLSX_PATH=/ruta/al/excel.xlsx npm test` (usa Postgres en memoria; sin el Excel se saltean las pruebas de datos).
