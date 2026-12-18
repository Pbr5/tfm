# Estudio RPG

> Estudiar jugando: una aplicación web con IA que convierte los PDF de estudio en **aventuras de rol gamificadas**, pensada especialmente para alumnado con **TDAH**.

Trabajo Fin de Máster — Universidad Carlos III de Madrid.

El profesor sube el material de una asignatura y la IA lo transforma en **misiones**: trocea el temario, lo etiqueta por niveles de Bloom, genera resúmenes, flashcards, pistas y un test. El alumno lo estudia a su ritmo, con un planificador que reparte el trabajo hasta la fecha del examen y respeta su horario real.

---

## ✨ Características

- **Tres modos de IA** sobre un mismo formato de "misión":
  - **Teoría** — trocea el temario en misiones con resumen, conceptos clave, flashcards y un test de repaso editable.
  - **Ejercicios** — detecta los ejercicios dentro del PDF y ofrece **pistas graduales y socráticas** (sin dar la solución).
  - **Examen** — el alumno sube su material y la IA le arma un plan de estudio con repaso espaciado repartido por días.
- **Vista foco**: el PDF original del profesor (anotable), un cuaderno y un temporizador tipo pomodoro, sin distracciones.
- **Planificador** por franjas horarias, con micro-descansos, e import/export con Google Calendar (`.ics`).
- **Mapa de aventura**, XP, logros, títulos, tienda y temas accesibles (alto contraste, modo calma).
- **Foro de dudas por clase**, con respuesta oficial del profesor y notificaciones.
- **Analíticas** por clase: tiempos, pistas pedidas, dificultad percibida y preguntas más falladas.
- **Roles y acceso**: registro con correo UC3M; el dominio decide el rol (alumno vs profesor), y un profesor puede unirse a la clase de un compañero como **coprofesor**.

---

## 🧱 Arquitectura

```
Navegador (React + Vite + MUI)
        │  llama solo al backend, nunca directamente a la IA
        ▼
Backend propio (Node + Express)  ──►  IA (Mistral / Groq / Gemini)
        │   orquesta: extrae y trocea PDF, llama a la IA,
        │   planifica el estudio y regula el ritmo de peticiones
        ▼
Supabase  (Auth · PostgreSQL + RLS · Storage de PDF)
```

- **Frontend**: React, Vite y Material UI.
- **Backend**: Node con Express, actúa como *proxy* y concentra toda la lógica pesada (extracción y troceado de PDF, llamadas a la IA, planificación). Incluye caché de generaciones, regulador de cuota por tokens/minuto y reintentos.
- **Datos**: [Supabase](https://supabase.com) — autenticación, base de datos PostgreSQL con **RLS (seguridad a nivel de fila)** y almacenamiento de los PDF en un *bucket* privado con URLs firmadas.
- **IA — modelo BYOK (*Bring Your Own Key*)**: cada usuario usa su propia cuenta gratuita de IA (Mistral, Groq o Gemini) y pega su clave en la app. La clave se guarda **solo en el navegador**, nunca en la base de datos. El backend es agnóstico al proveedor.

---

## 🚀 Puesta en marcha

> ⚠️ **El proyecto no funciona solo con clonarlo.** Por seguridad, los archivos con claves (`.env.local` y `backend/.env`) **no están en el repositorio**: cada persona debe crear los suyos y montar su propio proyecto de Supabase. Abajo se explica paso a paso. Tienes archivos `.env.example` como plantilla.

### Qué tienes que crear tú (no viene en el repo)
- Tu propio **proyecto de Supabase** (con la base de datos montada y el *bucket* `pdfs`).
- El archivo **`.env.local`** (frontend) con la URL y la *anon key* de tu Supabase.
- El archivo **`backend/.env`** (proveedor de IA y puerto).
- Una **clave de IA gratuita** (Mistral, Groq o Gemini): se pega en la propia app al usarla.

> 📧 **Nota:** el registro está limitado a correos de la UC3M (`@alumnos.uc3m.es` para alumnado, cualquier otro `@uc3m.es` para profesorado). Para probarlo con otros correos, hay que ajustar la regla de dominio en `sql/auth_roles.sql` y en `src/lib/auth.jsx`.

### Requisitos
- Node.js 18 o superior
- Una cuenta gratuita de [Supabase](https://supabase.com)
- Una clave de IA gratuita de Mistral, Groq o Gemini (para generar contenido)

### 1. Clonar e instalar
```bash
git clone https://github.com/<tu-usuario>/estudio-rpg.git
cd estudio-rpg

# Frontend
npm install

# Backend
cd backend
npm install
cd ..
```

### 2. Configurar Supabase
En tu proyecto de Supabase, ejecuta en el **SQL Editor** los scripts de la carpeta `sql/` **en orden** (el número del nombre indica el orden):

1. `01_auth_roles.sql` — registro por correo UC3M, rol automático y NIA.
2. `02_clases_coprofesores.sql` — clases privadas y coprofesores.
3. `03_profiles_profesor.sql` — el profesor ve el perfil de sus alumnos.
4. `04_foro_permisos.sql` — foro accesible por clase.
5. `05_entregas.sql` y `06_analiticas.sql` — entregas y analíticas.
6. *(Opcional, datos de demo)* `07_seed_demo.sql` y `08_seed_ejercicios.sql`.

Además, en el panel de Supabase:
- **Authentication → Email**: activa *Confirm email*.
- **Authentication → URL Configuration**: pon la URL de la app como *Site URL* (p. ej. `http://localhost:5173`).
- **Storage**: crea un *bucket* privado llamado `pdfs`.

### 3. Variables de entorno

**Frontend** — crea un archivo `.env.local` en la raíz (tienes `.env.example` de referencia):
```env
VITE_SUPABASE_URL=https://TU-PROYECTO.supabase.co
VITE_SUPABASE_ANON_KEY=tu_anon_key
```
> El frontend llama al backend en `http://localhost:3001`, fijado en el código (`src/lib/`). Si algún día alojas el backend en otra URL, cambia esa constante.

**Backend** — crea `backend/.env` (tienes `backend/.env.example` de referencia):
```env
PORT=3001
PROVEEDOR=groq            # groq | gemini | mistral

# Claves de respaldo opcionales (con BYOK, cada usuario pone la suya en la app)
GROQ_API_KEY=
GEMINI_API_KEY=
MISTRAL_API_KEY=

# Opcional: modelos por defecto
# GROQ_MODEL=openai/gpt-oss-20b
# GEMINI_MODEL=gemini-2.5-flash
# MISTRAL_MODEL=mistral-small-latest
```

### 4. Arrancar
```bash
# Terminal 1 — backend (http://localhost:3001)
cd backend
node server.js

# Terminal 2 — frontend (http://localhost:5173)
npm run dev
```

Abre `http://localhost:5173`, regístrate con un correo UC3M y conecta tu clave de IA desde la app.

---

## 🧩 Cómo estructura la IA el temario

La IA **no reescribe** el material: decide **qué páginas** del PDF cubre cada misión y devuelve siempre la misma estructura (título, rango de páginas, resumen, conceptos, nivel de Bloom, minutos, XP y flashcards). Ese mismo "contrato" sirve para teoría, ejercicios y examen. El **test** y las **pistas** se generan con llamadas aparte, porque operan a otro nivel (el test es uno por aventura; las pistas, bajo demanda).

Si la IA falla o se agota la cuota gratuita, hay una **degradación elegante**: se genera un plan básico troceando el PDF por páginas, de modo que siempre se puede estudiar.

---

## 🔭 Trabajo futuro

- Despliegue en un servidor online (producción) para su uso real.
- Generación del examen **por trozos / bajo demanda** (hoy se genera entero de una vez y con material grande puede tardar).
- Evaluación con alumnado real, con y sin TDAH, midiendo uso, finalización y utilidad percibida.

---

## 👩‍💻 Autoría

Trabajo Fin de Máster — **Patricia Barbero Rodríguez**
Universidad Carlos III de Madrid.

---

> ℹ️ La estructura de carpetas y los nombres de las variables (`VITE_BACKEND_URL`, carpeta `sql/`) son orientativos: ajústalos a cómo tengas organizado tu repositorio.
