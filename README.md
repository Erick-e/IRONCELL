# IRONCELL — Versión Web (Inventario, Ventas y Ganancias)

Aplicación web responsiva para escritorio y celular conectada a PostgreSQL vía Supabase Auth + PostgREST (protegida con Row Level Security), lista para alojarse en GitHub Pages.

## Variables de entorno requeridas

Solo se utilizan credenciales **públicas** de cliente (nunca `service_role` ni cadenas `postgresql://`):

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Copia `.env.example` como `.env` para desarrollo local, o agrégalas en **GitHub → Settings → Secrets and variables → Actions** para el despliegue automático.

## Comandos

```bash
npm install
npm run dev
npm run typecheck
npm run build
```

## Despliegue en GitHub Pages

1. Sube este proyecto a un repositorio en GitHub (rama `main` o `master`).
2. En **Settings → Pages**, selecciona **Source: GitHub Actions**.
3. En **Settings → Secrets and variables → Actions**, crea los secretos `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
4. Cada `push` a `main` ejecutará `.github/workflows/deploy.yml` y publicará la carpeta `dist/`.
