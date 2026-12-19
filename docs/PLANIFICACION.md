# Padel Club - Planificación del proyecto

Sistema de gestión de reservas de canchas de pádel, con clases de profesores y (a futuro) torneos.
Este documento es la planificación: dominio, alcance, reglas de negocio, arquitectura y hoja de ruta.
El `README.md` del repo va a ser otro archivo, más corto: qué hace el proyecto, capturas y cómo correrlo.

> Estado: planificación (sin código todavía). Última actualización: 2026-12-18.

---

## 1. Objetivo

Que un club de pádel gestione sus canchas sin planillas ni mensajes cruzados:

- Los jugadores ven la disponibilidad y reservan.
- El dueño confirma cada reserva cuando recibe el pago (fuera del sistema).
- Los profesores gestionan sus alumnos, horarios y clases.

También es un proyecto de portfolio, así que prioriza reglas de negocio reales, tests y despliegue por sobre la cantidad de funciones.

## 2. Stack

| Capa | Tecnología | Por qué |
|---|---|---|
| Backend | Node.js + TypeScript + **NestJS** | Estructura modular parecida a Spring |
| Base de datos | **MongoDB** (replica set de un nodo) | Las transacciones lo requieren |
| ODM | Mongoose (`@nestjs/mongoose`) | |
| Auth | JWT + Passport + bcrypt, con roles | |
| Validación | `class-validator` + `class-transformer` | |
| Frontend | **React + Vite + TypeScript** | |
| Tests | Jest (back) y Vitest (front) | |
| Infra | Docker + docker-compose | Mongo, API y front con un comando |
| CI/CD | GitHub Actions (tests + build) | Si el repo está en GitLab, usar GitLab CI |
| Mails | Nodemailer con Mailtrap/Ethereal (modo test) | |

## 3. Dominio

### Roles

| Rol | Qué hace |
|---|---|
| **Admin** (dueño del club) | Gestiona canchas, horarios, precios; confirma pagos; ve y cancela cualquier reserva |
| **Jugador** | Se registra, reserva canchas, cancela las suyas |
| **Profesor** (etapa 2) | Panel propio: disponibilidad, solicitudes, clases y alumnos |

### Duraciones y bloques

- La unidad mínima de tiempo es un **bloque de 30 minutos**.
- **Reserva de cancha: 90 min = 3 bloques.**
- **Clase: 60 min = 2 bloques.**
- Las duraciones se validan en el servicio. El modelo no las impone, así que cambiarlas no obliga a migrar datos.
- El horario del club es configurable (ej. 8:00 a 23:00). Las fechas se guardan en UTC y se muestran en `America/Argentina/Buenos_Aires`.
- Para ofrecer turnos de 90 min, la disponibilidad solo muestra inicios con 3 bloques libres contiguos.

### Niveles / categorías

- Valores: `PRINCIPIANTE`, damas `D8, D7, ..., D1` y caballeros `C9, C8, ..., C1`.
- **La categoría es opcional** (`category: null` = "sin definir"): un jugador nuevo puede no conocerla todavía.
  Puede declararla él, y el admin (o, en la etapa 2, el profesor que lo evalúa) puede asignarla o corregirla.
- La categoría se **guarda en el perfil desde el MVP 1** (opcional), aunque se use recién en la etapa 2.
- Cada clase tendrá `allowedCategories: string[]`. Al inscribirse se valida que la categoría del alumno esté en la lista.
  No se comparan categorías con un número, porque no hay un orden entre damas y caballeros.
- Un alumno sin categoría puede enviar una solicitud de clase; el profesor lo evalúa y le asigna una.

## 4. Modelo de datos

Idea central: **separar "qué se reserva" de "quién ocupa la cancha"**.
`court_slots` es el único lugar donde se decide si una cancha está ocupada. Hoy lo usan las reservas,
después las clases y los partidos de torneo.

| Colección | Contenido | Etapa |
|---|---|---|
| `users` | email, passwordHash, nombre, teléfono, rol, `category` (opcional) | 1 |
| `courts` | nombre, tipo (techada/descubierta), activa, precio | 1 |
| `club_settings` | horario de apertura/cierre, días cerrados, **tiempo de vencimiento de reservas pendientes** (editable por el dueño) | 1 |
| `pricing_rules` | reglas de precio: base, tipo de día, franja horaria, promociones, prioridad y vigencia | 1 |
| `holidays` | feriados cargados por el admin | 1 |
| `bookings` | jugador, cancha, inicio, fin, estado, `holdExpiresAt`, **`price` (snapshot al solicitar)**, notas | 1 |
| `court_slots` | `courtId`, `slotStart`, `source: { type, refId }` | 1 |
| `instructors` | perfil público del profesor, bio, teléfono de contacto | 2 |
| `instructor_availability` | franjas semanales y excepciones | 2 |
| `lesson_requests` | solicitud de un alumno a un profesor | 2 |
| `lessons` | profesor, cancha, inicio, capacidad (1-4), `allowedCategories`, estado | 2 |
| `enrollments` | alumno inscripto a una clase | 2 |
| `tournaments`, `matches` | | 3 |

### Garantía anti doble reserva

- Índice único en `court_slots` sobre `(courtId, slotStart)`.
- Crear una reserva inserta 3 bloques (o 2 para una clase) **dentro de una transacción**: o entran todos o ninguno.
- Si el índice rechaza un bloque, la API devuelve **409 Conflict** con un mensaje claro.
- Mongo necesita un replica set para transacciones. En Docker se levanta un solo nodo con `--replSet rs0`.

```mermaid
erDiagram
    USER ||--o{ BOOKING : reserva
    COURT ||--o{ BOOKING : "es reservada"
    BOOKING ||--|{ COURT_SLOT : ocupa
    COURT ||--o{ COURT_SLOT : tiene
    USER ||--o| INSTRUCTOR : "puede ser"
    INSTRUCTOR ||--o{ LESSON : dicta
    LESSON ||--|{ COURT_SLOT : ocupa
    LESSON ||--o{ ENROLLMENT : tiene
    USER ||--o{ ENROLLMENT : "se inscribe"
    USER ||--o{ LESSON_REQUEST : envia
    INSTRUCTOR ||--o{ LESSON_REQUEST : recibe
```

## 5. Reglas de negocio

### Reservas de cancha (MVP 1)

1. Una reserva dura 90 min y empieza en un bloque dentro del horario del club.
2. Una cancha no puede tener dos cosas en el mismo bloque (lo garantiza la base).
3. El jugador **solicita** la reserva: queda en `PENDING` (solicitada) y **bloquea el horario** hasta `holdExpiresAt`.
   El plazo lo configura el dueño en `club_settings` (valor inicial sugerido: 2 horas).
4. El cobro es **externo al sistema**: el jugador acuerda el pago por WhatsApp con el dueño y envía el comprobante.
   Cuando el admin lo recibe, marca la reserva como `CONFIRMED`.
5. Si vence el plazo sin confirmación, la reserva pasa a `EXPIRED` y se liberan los bloques
   (tarea programada con `@nestjs/schedule`).
6. Cancelación: gratis hasta 24 h antes; después queda marcada como "cancelación tardía".
   Se implementa con el patrón **Strategy** para poder cambiar la política sin tocar el servicio.
7. Se envía un mail al crear, confirmar y cancelar, con el patrón **Observer** (eventos de NestJS).
8. Un jugador no puede tener más de N reservas pendientes a la vez (evita acaparar turnos).

### Precios (MVP 1)

1. El dueño configura reglas de precio en `pricing_rules`: precio base (por tipo de cancha) y variaciones por
   tipo de día (semana, fin de semana, feriado) y por franja horaria.
2. Los feriados los carga el admin en `holidays`, sin depender de una API externa.
3. Las promociones (descuento en % o monto, con fechas de vigencia) son un tipo más de regla con **prioridad**:
   si dos reglas se superponen, gana la de mayor prioridad. Se implementan después de las reglas básicas.
4. El cálculo vive en un `PricingService` y el precio es **visible antes de solicitar** (`GET /pricing/quote`).
5. Al solicitar se guarda el precio en la reserva (*snapshot*): cambiar las reglas después no altera reservas ya hechas.

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> CONFIRMED: admin confirma pago
    PENDING --> EXPIRED: vence el plazo
    PENDING --> CANCELLED: cancela jugador o admin
    CONFIRMED --> CANCELLED: cancelación
    CONFIRMED --> COMPLETED: pasó el turno
```

### Clases (etapa 2)

Se decidió el modelo de **panel del profesor + página pública + solicitud**, no la reserva autoservicio de clases:

1. Una **página pública** lista los profesores con sus días y horarios disponibles.
2. El alumno envía una **solicitud** (`lesson_request`) o contacta por WhatsApp con un link `wa.me`.
3. El profesor la gestiona en su panel y **crea la clase**: elige fecha, cancha libre, capacidad y categorías.
   Recién ahí se bloquean 2 bloques de cancha.
4. Capacidad por clase: 1 a 4 alumnos. Una clase individual es una clase con capacidad 1.
5. Un profesor no puede tener dos clases a la vez, y se valida que la clase caiga dentro de su disponibilidad.
6. El profesor ve y gestiona a sus alumnos, horarios y fechas desde un solo panel.
7. El cobro de clases también es externo al sistema.

### Torneos (etapa 3)

Inscripción de parejas por categoría, armado de fixture y partidos que ocupan canchas mediante `court_slots`.
Se define en detalle cuando se llegue.

## 6. Alcance

### Incluido en el MVP 1

- Registro, login y roles (admin y jugador) con JWT.
- Perfil con categoría opcional.
- CRUD de canchas y configuración del club (horario, vencimiento de reservas, precios y feriados).
- Grilla de disponibilidad por día y cancha.
- Solicitud de reserva de 90 min con transacción, índice único y vencimiento.
- Reglas de precio (base, día de semana, fin de semana, feriado, franja horaria) con el precio visible al solicitar. Las promociones llegan en una iteración posterior.
- Confirmación manual de pago por el admin.
- Cancelación con política Strategy.
- Mails con Observer.
- Panel del admin: vista diaria de reservas.
- Tests de la lógica de negocio, `docker-compose` y despliegue con link funcionando.
- README con capturas y decisiones técnicas.

### Fuera de alcance por ahora

- Pagos online (el cobro es siempre externo).
- Notificaciones por WhatsApp automáticas (solo links `wa.me`).
- App móvil, tiempo real y estadísticas.
- Etapas 2 y 3.

## 7. Endpoints del MVP 1

| Método | Ruta | Descripción | Rol |
|---|---|---|---|
| POST | `/auth/register` | Registro | público |
| POST | `/auth/login` | Login, devuelve JWT | público |
| GET | `/users/me` | Perfil propio | autenticado |
| PATCH | `/users/me` | Editar perfil y categoría | autenticado |
| GET/POST/PATCH | `/courts` | Gestión de canchas | admin (GET: todos) |
| GET/PUT | `/club-settings` | Horario del club y vencimiento de reservas | admin |
| GET | `/pricing/quote?courtId=...&start=...` | Precio de un turno antes de solicitarlo | autenticado |
| GET/POST/PATCH/DELETE | `/pricing-rules`, `/holidays` | Reglas de precio y feriados | admin |
| GET | `/availability?date=...` | Turnos libres de 90 min | autenticado |
| POST | `/bookings` | Solicitar reserva (queda `PENDING`) | jugador |
| GET | `/bookings/me` | Mis reservas | jugador |
| GET | `/bookings?date=...` | Reservas del día | admin |
| PATCH | `/bookings/:id/confirm` | Confirmar pago | admin |
| PATCH | `/bookings/:id/cancel` | Cancelar | dueño de la reserva o admin |

## 8. Arquitectura (NestJS)

```
src/
  auth/            # login, JWT, guards de roles
  users/
  courts/
  club-settings/
  availability/    # cálculo de turnos libres
  pricing/         # reglas de precio, feriados y cálculo del precio
  bookings/        # lógica de reservas + estados
    policies/      # Strategy: políticas de cancelación
  court-slots/     # ocupación de canchas (transacciones)
  notifications/   # Observer: mails ante eventos
  common/          # filtros de error, utilidades de fechas
```

Patrones de diseño que se usan de forma natural (y se documentan en el README final):

- **Strategy:** política de cancelación.
- **Observer:** notificaciones por eventos.
- **Repository / Service:** capas de acceso a datos y lógica.

## 9. Hoja de ruta

| Etapa | Contenido | Entregable |
|---|---|---|
| 0 | Setup: Nest, Mongo con replica set en Docker, lint, estructura | Proyecto corriendo |
| 1 | Auth + roles + categoría | Login funcionando |
| 2 | Canchas, configuración del club, precios y disponibilidad | Grilla de turnos con precios |
| 3 | Reservas: bloques, transacción, índice único, vencimiento | Reserva sin doble booking |
| 4 | Confirmación de pago, cancelación (Strategy), mails (Observer) | Ciclo completo de reserva |
| 5 | Frontend React: jugador y admin | Aplicación usable |
| 6 | Tests, Docker, CI, despliegue y README | **MVP 1 publicable** |
| 7 | Profesores, página pública, solicitudes y clases | Etapa 2 |
| 8 | Torneos | Etapa 3 |

Con el MVP 1 terminado ya se puede usar el proyecto en el CV y en postulaciones.

## 10. Decisiones tomadas

| Tema | Decisión |
|---|---|
| Unidad de tiempo | Bloques de 30 min |
| Duraciones | Cancha 90 min, clase 60 min, validadas en el servicio |
| Anti doble reserva | Índice único + transacción (no solo validación en código) |
| Cobro | Externo al sistema (WhatsApp); el admin confirma manualmente |
| Reserva pendiente | Bloquea el horario con vencimiento |
| Clases | Panel del profesor + página pública + solicitud; el profesor asigna |
| Categorías | `PRINCIPIANTE`, D8-D1, C9-C1; validadas contra `allowedCategories` de la clase |
| Categoría del jugador | Opcional; la puede asignar el admin o el profesor |
| Vencimiento de pendientes | Configurable por el dueño en `club_settings` |
| Precios | Reglas configurables; precio visible al solicitar y guardado en la reserva |
| Reservas | El jugador *solicita*; el admin confirma |

## 11. Preguntas abiertas

- [x] Categorías: `PRINCIPIANTE`, D8-D1 y C9-C1, opcionales por jugador.
- [x] El vencimiento de reservas pendientes y los precios son configurables por el dueño.
- [ ] Valor inicial del vencimiento (se propone 2 h).
- [ ] Máximo de reservas pendientes por jugador.
- [ ] Si una clase de 60 min bloquea 60 o 90 min de cancha (hoy se asume 60).
- [ ] Cómo se combinan las reglas de precio y las promociones (se propone prioridad numérica).
- [ ] Si el profesor elige la cancha o la asigna el admin.
- [ ] Qué pasa con una clase que no llega al mínimo de alumnos.
- [ ] Si un alumno sin categoría se inscribe directo o solo vía solicitud (se propone solo vía solicitud).
