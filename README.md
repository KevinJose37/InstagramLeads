# 🧲 InstaLeads Pro

> **Extensión de Google Chrome para generación de leads en Instagram Web**

Herramienta profesional que permite analizar perfiles de Instagram, extraer datos públicos mediante scraping DOM, automatizar navegación/mensajería con comportamiento humano simulado, y optimizar procesos de prospección — todo desde un panel flotante integrado directamente en Instagram Web.

---

## 📋 Tabla de Contenidos

- [Características](#-características)
- [Arquitectura](#-arquitectura)
- [Estructura del Proyecto](#-estructura-del-proyecto)
- [Instalación](#-instalación)
- [Uso](#-uso)
- [Módulos Principales](#-módulos-principales)
- [Sistema Anti-Bloqueo](#-sistema-anti-bloqueo)
- [Sistema de Mensajería](#-sistema-de-mensajería)
- [Backend API (Stub)](#-backend-api-stub)
- [Buenas Prácticas](#-buenas-prácticas-anti-bloqueo)
- [Roadmap](#-roadmap)
- [Notas para Agentes AI](#-notas-para-agentes-ai)

---

## ✨ Características

### Detección de Contexto
- Detecta automáticamente la página actual: perfil, seguidores, seguidos, publicación, DM, feed, historias
- Monitoreo de navegación SPA (intercepta `pushState/popstate` + `MutationObserver`)
- Actualización automática del panel al cambiar de página

### Extracción de Datos (Scraping DOM)
- **Perfil completo**: usuario, nombre, bio, avatar, seguidores, seguidos, publicaciones, web, verificación, privacidad
- **Lista de seguidores/seguidos**: scroll automático en modal con extracción progresiva (hasta 500 por defecto)
- **Grid de publicaciones**: URLs y thumbnails visibles
- **Exportación CSV** con codificación UTF-8 (BOM)

### Automatización RPA
- Motor de tareas con cola de ejecución secuencial
- **Estado de máquina**: idle → running → paused → completed → error
- Controles: pausa, reanudación y detención en cualquier momento
- Integración con anti-bloqueo para safety checks antes de cada acción

### Simulación Humana
- Delays gaussianos (distribución normal, no uniforme)
- Cadena completa de eventos de mouse: `mouseover → mousemove → mousedown → mouseup → click`
- Tipeo carácter por carácter con velocidad variable
- Scroll gradual con pausas de "lectura"
- Período de calentamiento (5 min iniciales con delays 2x)

### Mensajería
- **3 modos**: Manual, Plantillas dinámicas, IA (preparado para futuro)
- Motor de plantillas con variables: `{username}`, `{fullName}`, `{bio}`, `{date}`, `{myName}`, etc.
- CRUD de plantillas persistido en chrome.storage
- Vista previa de mensajes
- Envío batch a múltiples usuarios

### UI/UX
- Panel flotante glassmorphism oscuro inyectado en Instagram
- 5 pestañas: Panel, Scraper, Mensajes, Configuración, Logs
- Draggable, minimizable (FAB), responsive
- Indicadores de estado con animaciones (pulsing, shake)
- Logs en tiempo real con filtros por nivel
- Barra de progreso animada para operaciones

---

## 🏗️ Arquitectura

```
┌────────────────────────────────────────────────┐
│              Chrome Extension (MV3)            │
│                                                │
│  ┌──────────────────────────────────────────┐  │
│  │        Background Service Worker         │  │
│  │  - Lifecycle management                  │  │
│  │  - Daily counter reset (Alarms API)      │  │
│  │  - Badge updates                         │  │
│  │  - Message routing                       │  │
│  └──────────────────┬───────────────────────┘  │
│                     │                          │
│  ┌──────────────────┼───────────────────────┐  │
│  │      Content Scripts (instagram.com)     │  │
│  │                  │                       │  │
│  │  ┌──────────────────────────────────┐    │  │
│  │  │         Core Modules             │    │  │
│  │  │  - Context Detector              │    │  │
│  │  │  - DOM Scraper                   │    │  │
│  │  │  - RPA Engine                    │    │  │
│  │  │  - Messaging System              │    │  │
│  │  │  - Anti-Block Guard              │    │  │
│  │  └──────────────────────────────────┘    │  │
│  │                                          │  │
│  │  ┌──────────────────────────────────┐    │  │
│  │  │      Floating Panel UI           │    │  │
│  │  │  (Injected into Instagram DOM)   │    │  │
│  │  └──────────────────────────────────┘    │  │
│  └──────────────────────────────────────────┘  │
│                                                │
│  ┌──────────────────────────────────────────┐  │
│  │         Extension Popup (Icon)           │  │
│  │  - Status, stats, panel toggle           │  │
│  └──────────────────────────────────────────┘  │
│                                                │
│  ┌──────────────────────────────────────────┐  │
│  │        Shared Modules                    │  │
│  │  - Constants, Utils, Storage, Logger     │  │
│  │  - Auth Stub                             │  │
│  └──────────────────────────────────────────┘  │
└────────────────────────────────────────────────┘

        ┌ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┐
                Backend API (Stub)
        │   FastAPI + JWT + PostgreSQL      │
            /api/login
        │   /api/validate-token             │
            /api/get-user-plan
        │   (NO CONECTADO)                  │
        └ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┘
```

---

## 📁 Estructura del Proyecto

```
InstagramLeads/
├── extension/                     # Extensión de Chrome
│   ├── manifest.json              # Manifest V3
│   ├── icons/                     # Íconos (16, 48, 128px)
│   ├── background/
│   │   └── service-worker.js      # Service Worker
│   ├── content/
│   │   ├── content.js             # Entry point + Panel UI
│   │   ├── context-detector.js    # Detección de contexto
│   │   ├── scraper.js             # Extracción DOM
│   │   ├── rpa-engine.js          # Motor de automatización
│   │   ├── messaging.js           # Sistema de mensajería
│   │   └── anti-block.js          # Guard anti-bloqueo
│   ├── popup/
│   │   ├── popup.html/css/js      # Popup de la extensión
│   ├── panel/
│   │   └── panel.css              # Estilos del panel flotante
│   ├── shared/
│   │   ├── constants.js           # Selectores, config, límites
│   │   ├── utils.js               # Utilidades compartidas
│   │   ├── logger.js              # Sistema de logging
│   │   ├── storage.js             # Wrapper chrome.storage
│   │   └── auth-stub.js           # Autenticación (stub)
│   └── styles/
│       └── global.css             # Variables CSS del design system
│
├── backend/                       # API Backend (Stub)
│   ├── main.py                    # FastAPI app
│   ├── config.py                  # Configuración
│   ├── requirements.txt           # Dependencias Python
│   ├── routes/
│   │   ├── auth.py                # /login, /validate-token
│   │   └── users.py               # /get-user-plan
│   ├── middleware/
│   │   └── jwt_auth.py            # Middleware JWT
│   ├── models/
│   │   └── user.py                # Modelos (stub)
│   └── database/
│       └── db.py                  # Conexión BD (stub)
│
└── README.md                      # Este archivo
```

---

## 🚀 Instalación

### Extensión de Chrome (Developer Mode)

1. **Clona el repositorio:**
   ```bash
   git clone <repo-url>
   cd InstagramLeads
   ```

2. **Abre Chrome** y navega a `chrome://extensions/`

3. **Activa "Modo desarrollador"** (esquina superior derecha)

4. **Haz clic en "Cargar descomprimida"** y selecciona la carpeta `extension/`

5. **Navega a Instagram** → El panel flotante aparecerá automáticamente

### Backend (Opcional — no conectado)

```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

El API estará disponible en `http://localhost:8000/docs` (Swagger UI)

---

## 📖 Uso

### Panel Flotante
- El panel aparece automáticamente al visitar Instagram
- Arrástralo desde el header para reposicionar
- Minimízalo con el botón `−` (aparece un FAB circular)
- Usa las pestañas para navegar entre funciones

### Analizar un Perfil
1. Navega al perfil de un usuario en Instagram
2. El panel detecta automáticamente el contexto y muestra datos básicos
3. Haz clic en **"Analizar Perfil"** para extracción completa
4. Los datos se guardan automáticamente

### Extraer Seguidores/Seguidos
1. Ve a un perfil y haz clic en **"Extraer Seguidores"**
2. Se abre la lista de seguidores y comienza el scroll automático
3. El progreso se muestra en la barra
4. Al finalizar, se descarga automáticamente un CSV

### Enviar Mensajes
1. Selecciona el modo de mensajería (Manual o Plantilla)
2. Para plantillas: crea o selecciona una plantilla en la pestaña "Mensajes"
3. Ingresa el nombre de usuario destinatario
4. Haz clic en "Enviar Mensaje"
5. El motor RPA navega al perfil, abre DM, y escribe el mensaje

### Exportar Datos
- Pestaña **Scraper** → botón "Exportar CSV"
- Se descarga un archivo CSV con todos los perfiles analizados

---

## 🧩 Módulos Principales

### Context Detector (`context-detector.js`)
Intercepta `history.pushState/replaceState` y `popstate` para detectar cambios de página en la SPA de Instagram. Usa `MutationObserver` para detectar apertura de modales (seguidores/seguidos).

### Scraper (`scraper.js`)
Estrategia de selectores multi-capa:
1. **Prioridad**: `aria-label`, `role`, `data-*` (más estables)
2. **Secundario**: Selectores estructurales (`header section ul li:nth-child(2)`)
3. **Fallback**: Clases CSS (volátiles, sujetas a cambio)

Todos los selectores están centralizados en `constants.js`.

### RPA Engine (`rpa-engine.js`)
Cola de tareas con ejecutores tipados:
- `navigateToProfile` → Navega a un perfil
- `scrapeCurrentProfile` → Extrae datos del perfil actual
- `openFollowers/Following` → Abre el modal
- `scrapeList` → Extrae usuarios del modal
- `openDM` → Abre conversación directa
- `sendMessage` → Envía mensaje con tipeo simulado
- `wait` → Pausa programada

### Anti-Block Guard (`anti-block.js`)
- **Rate Limiter**: Límites por hora y por día
- **Circuit Breaker**: 3 errores en 10 min → pausa 1 hora
- **Error Detection**: Detecta diálogos de "Inténtalo más tarde", "Acción bloqueada", captchas
- **Exponential Backoff**: 2^n minutos con jitter (±20%)

---

## 🛡️ Sistema Anti-Bloqueo

### Límites por Defecto
| Parámetro | Valor |
|---|---|
| Acciones/hora | 20 |
| Acciones/día | 150 |
| DMs/día | 30 |
| Delay entre acciones | 5–30 segundos (gaussiano) |
| Delay entre caracteres | 30–120ms |
| Calentamiento | 5 min iniciales con delays 2x |

### Circuit Breaker
```
Error detectado → Backoff exponencial (1 min × 2^n)
3 errores en 10 min → CIRCUIT BREAK: Pausa 1 hora completa
Reset manual disponible
```

### Errores Detectados Automáticamente
- "Inténtalo más tarde" / "Try again later"
- "Acción bloqueada" / "Action blocked"
- "Actividad sospechosa" / "Suspicious activity"
- Páginas de captcha/challenge

### Recomendaciones
1. **No usar en horas atípicas** (2AM–6AM levanta sospechas)
2. **Empezar con límites conservadores** e ir aumentando gradualmente
3. **Usar la cuenta normalmente** entre sesiones de automatización
4. **Evitar más de 200 acciones/día** incluso si el software lo permite
5. **Variar los mensajes** — plantillas idénticas a muchos usuarios son detectables
6. **No ejecutar en múltiples cuentas** desde la misma IP simultáneamente

---

## 💬 Sistema de Mensajería

### Variables de Plantilla
| Variable | Descripción |
|---|---|
| `{username}` | Nombre de usuario del destinatario |
| `{fullName}` | Nombre completo del destinatario |
| `{bio}` | Biografía del destinatario |
| `{date}` | Fecha actual (DD/MM/YYYY) |
| `{time}` | Hora actual (HH:MM) |
| `{day}` | Día de la semana |
| `{myName}` | Tu nombre (configurado en Settings) |
| `{custom1}` | Campo personalizado 1 |
| `{custom2}` | Campo personalizado 2 |

### Ejemplo de Plantilla
```
Hola {username}, soy {myName}. Vi tu perfil y me llamó mucho 
la atención tu trabajo. ¿Tendrías un momento esta semana para 
conversar sobre una posible colaboración?

¡Saludos y buen {day}!
```

---

## 🔌 Backend API (Stub)

### Endpoints

| Método | Ruta | Descripción |
|---|---|---|
| POST | /api/login | Login con email/password → JWT |
| GET | /api/validate-token | Validar token JWT |
| GET | /api/get-user-plan | Obtener plan del usuario |
| GET | /health | Health check |

### Planes Predefinidos

| Plan | Acciones/día | DMs/día | Seguidores/scrape | Precio |
|---|---|---|---|---|
| Free | 50 | 10 | 100 | $0 |
| Pro | 300 | 50 | 1,000 | $29.99/mes |
| Enterprise | 999 | 200 | 5,000 | $99.99/mes |
| Developer | 999 | 999 | 500 | $0 (dev) |

> **Nota**: Actualmente la extensión opera en modo desarrollador con todas las funciones habilitadas. El backend no está conectado.

---

## 🎯 Buenas Prácticas Anti-Bloqueo

### DO ✅
- Usar delays largos entre acciones (10-30s recomendado)
- Variar el contenido de los mensajes
- Hacer pausas largas entre sesiones
- Usar la cuenta manualmente entre automatizaciones
- Mantener los límites diarios conservadores
- Empezar gradualmente (pocos mensajes/día e ir incrementando)

### DON'T ❌
- No enviar el mismo mensaje exacto a muchos usuarios
- No automatizar durante horas seguidas sin pausas
- No superar 200 acciones por día
- No usar en horas atípicas (madrugada)
- No ejecutar múltiples cuentas simultáneamente
- No usar APIs privadas de Instagram
- No intentar bypass de verificaciones de seguridad

---

## 🗺️ Roadmap

### Fase 1: Core ✅ (Actual)
- [x] Extensión base con Manifest V3
- [x] Detección de contexto
- [x] Scraping de perfiles
- [x] Extracción de seguidores/seguidos
- [x] Motor RPA con cola de tareas
- [x] Sistema de mensajería con plantillas
- [x] Anti-bloqueo (delays, circuit breaker)
- [x] Panel flotante UI completo
- [x] Exportación CSV
- [x] Backend stub (FastAPI)

### Fase 2: Mejoras
- [ ] Conectar backend con extensión (JWT real)
- [ ] Base de datos PostgreSQL
- [ ] Dashboard de analytics (perfiles vistos, conversiones)
- [ ] CRM básico integrado (notas, tags, seguimiento)
- [ ] Búsqueda y filtrado de perfiles scrapeados

### Fase 3: IA y Escala
- [ ] Generación de mensajes con IA (OpenAI/Anthropic)
- [ ] Auto-personalización de mensajes según bio del target
- [ ] Detección inteligente del mejor momento para contactar
- [ ] A/B testing de plantillas
- [ ] Proxy rotation para múltiples cuentas

### Fase 4: Productización
- [ ] Panel de administración web
- [ ] Sistema de suscripciones (Stripe)
- [ ] Onboarding guiado
- [ ] Publicación en Chrome Web Store
- [ ] Documentación completa para usuarios

---

## 🤖 Notas para Agentes AI

### Contexto del Proyecto
Este proyecto es una extensión de Chrome (Manifest V3) para generación de leads en Instagram. Opera 100% mediante DOM manipulation — no usa APIs privadas de Instagram. La extensión está en **modo desarrollador** sin autenticación real.

### Selectores DOM Críticos
Todos los selectores de Instagram están centralizados en `extension/shared/constants.js`. Instagram usa CSS Modules con hashes dinámicos, por lo que la estrategia es:
1. Priorizar `aria-label`, `role`, `data-*` attributes
2. Selectores estructurales como fallback
3. Los selectores de clase **cambian frecuentemente** y deben evitarse

### Puntos de Extensión
- **Nuevos tipos de tareas RPA**: Agregar en `TASK_EXECUTORS` dentro de `rpa-engine.js`
- **Nuevas variables de plantilla**: Agregar en `VARIABLES` dentro de `messaging.js`
- **Nuevos selectores**: Actualizar `IL_CONSTANTS.SELECTORS` en `constants.js`
- **Conectar backend**: Modificar `auth-stub.js` — los endpoints ya están definidos como comentarios

### Patrones Importantes
- **IIFE modules**: Cada módulo usa `const Module = (() => { ... })()` para encapsulación
- **Event-driven**: Los módulos se comunican via listeners/callbacks
- **Chrome APIs**: `chrome.storage.local`, `chrome.runtime.sendMessage`, `chrome.alarms`
- **Anti-blocking**: Siempre llamar `ILAntiBlock.preActionCheck()` antes de acciones automatizadas

### Testing
Para probar la extensión:
1. Cargar en Chrome como extensión desempaquetada (`chrome://extensions`, Developer Mode)
2. Navegar a `https://www.instagram.com/` (debe estar logueado)
3. El panel flotante aparecerá automáticamente
4. Abrir DevTools (F12) → Console para ver logs detallados con prefijo `[InstaLeads]`

### Advertencias
- Instagram cambia su DOM frecuentemente — los selectores pueden romperse
- No hacer scraping agresivo — respetar los delays configurados
- El modo de mensajería automática puede resultar en restricciones de cuenta
- Siempre probar primero con una cuenta secundaria

---

## 📄 Licencia

Uso privado. No destinado para distribución pública.

---

*Construido con ❤️ para optimización de prospección digital.*