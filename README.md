# HVAC Maintenance Manager

Sistema de gestión de mantenimientos de aire acondicionado para pequeños negocios en Puerto Rico.

## Stack

- **Frontend**: React 18 + Vite 5 + TypeScript 5 + Tailwind CSS 3
- **Backend**: Supabase (PostgreSQL + Auth + Edge Functions)
- **Calendario**: Google Calendar API (OAuth 2.0)
- **Email**: Resend (3,000 emails/mes gratis)
- **Deploy**: Cloudflare Pages

---

## Requisitos

- Node.js 20+
- Cuenta de [Supabase](https://supabase.com) (plan Free)
- Proyecto en [Google Cloud Console](https://console.cloud.google.com) con Calendar API habilitada
- Cuenta de [Cloudflare Pages](https://pages.cloudflare.com) (plan Free)
- (Opcional) Cuenta de [Resend](https://resend.com) para reportes por email

---

## Configuración inicial

### 1. Clonar e instalar dependencias

```bash
git clone https://github.com/butter6482/HVAC-YAN.git
cd HVAC-YAN
npm install
```

### 2. Configurar Supabase

1. Crea un proyecto en [app.supabase.com](https://app.supabase.com)
2. En **SQL Editor**, ejecuta en orden:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_rls_policies.sql`
3. En **Authentication → Providers**, desactiva "Email confirmations" si deseas
4. Copia tu **URL** y **anon key** de **Settings → API**

### 3. Crear usuario administrador

Supabase está configurado con `enable_signup = false`. Crea el usuario manualmente:

```sql
-- En el SQL Editor de Supabase
SELECT supabase_admin.create_user(
  '{"email": "tu@email.com", "password": "contraseña-segura", "email_confirm": true}'
);
```

O desde **Authentication → Users → Add user** en el dashboard.

### 4. Configurar Google Cloud Console

1. Crea un proyecto en [console.cloud.google.com](https://console.cloud.google.com)
2. Habilita **Google Calendar API**
3. En **Credentials → OAuth 2.0 Client IDs**, crea una credencial tipo "Web application"
4. Agrega estos orígenes autorizados:
   - `http://localhost:5173` (desarrollo)
   - `https://tu-dominio.pages.dev` (producción)
5. Agrega estos URIs de redirección:
   - `http://localhost:5173/settings` (desarrollo)
   - `https://tu-dominio.pages.dev/settings` (producción)
6. Copia el **Client ID** y el **Client Secret**

### 5. Variables de entorno

Crea un archivo `.env` basado en `.env.example`:

```bash
cp .env.example .env
```

Edita `.env`:
```
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
VITE_GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com
```

### 6. Configurar secretos en Supabase Edge Functions

```bash
supabase secrets set GOOGLE_CLIENT_ID=tu-client-id
supabase secrets set GOOGLE_CLIENT_SECRET=tu-client-secret
supabase secrets set RESEND_API_KEY=re_xxxx   # opcional
```

### 7. Deploy de Edge Functions

```bash
supabase functions deploy google-auth
supabase functions deploy daily-check
supabase functions deploy monthly-report
supabase functions deploy calendar-sync
```

### 8. Configurar Cron Jobs (opcional)

En el **SQL Editor** de Supabase, ejecuta `supabase/migrations/003_cron_jobs.sql` después de habilitar la extensión `pg_cron` en **Database → Extensions**.

---

## Desarrollo local

```bash
npm run dev
```

La app estará disponible en `http://localhost:5173`.

### Ejecutar tests

```bash
npm test
```

---

## Deploy en Cloudflare Pages

1. Conecta el repositorio en [pages.cloudflare.com](https://pages.cloudflare.com)
2. Configura el build:
   - **Framework preset**: Vite
   - **Build command**: `npm run build`
   - **Output directory**: `dist`
3. Agrega las variables de entorno en **Settings → Environment variables**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_GOOGLE_CLIENT_ID`

---

## Estructura del proyecto

```
src/
├── components/     # StatusBadge, ClientForm, MaintenanceCard, etc.
├── hooks/          # useAuth, useClients, useMaintenanceRecords, useSettings
├── lib/            # supabase.ts (cliente)
├── pages/          # Dashboard, Clientes, Reportes, Configuración
├── services/       # calendarService.ts (Google Calendar)
├── types/          # Tipos TypeScript y constantes
└── utils/          # maintenance.ts, format.ts, pwa.ts

supabase/
├── functions/      # Edge Functions (Deno)
│   ├── google-auth/
│   ├── daily-check/
│   ├── monthly-report/
│   └── calendar-sync/
└── migrations/     # SQL: schema, RLS, cron jobs
```

---

## Límites del plan gratuito

| Servicio | Límite |
|----------|--------|
| Supabase DB | 500 MB |
| Supabase Edge Functions | 500K invocaciones/mes |
| Supabase Auth | 50K usuarios activos |
| Resend | 3,000 emails/mes |
| Cloudflare Pages | 500 builds/mes |
| Google Calendar API | 1M requests/día |

---

## Seguridad

- `service_role` key de Supabase **nunca** se expone al frontend
- Refresh tokens de Google guardados exclusivamente en la tabla `google_credentials` con RLS `ALL USING (false)` — solo accesibles por Edge Functions
- Verificación de `state` en el flujo OAuth para prevenir CSRF
- Renovación automática de access tokens con 5 minutos de margen

---

## Licencia

MIT
