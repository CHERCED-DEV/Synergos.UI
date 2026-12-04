/**
 * Domain model for the Educación vertical's <c>&lt;synergos-academy&gt;</c> — a real
 * LMS app (Udemy + Coursera + Platzi, doc 21 §2.4 + `deep-research/educacion.md`)
 * rebuilt **v2** as a **role-switch, hash-routed multi-page SPA** and the Ola-5
 * consumer of the reusable shell catalogue `@synergos/shells`:
 *
 *  - **ALUMNO (público):** SH-1 `syn-discovery-shell` catálogo (facetas es-CO:
 *    escuela/categoría · nivel · precio) → SH-2 `syn-detail-shell` PDD del curso
 *    (currículum acordeón módulos→lecciones · instructor · planes) → SH-3
 *    `syn-checkout-wizard` inscripción sobre el motor (cursos gratis = enroll
 *    directo) → **AULA gated** (reproductor + currículum con progreso + Q&A con
 *    `<synergos-comments-widget>` + recursos + tareas + quiz) → SH-4
 *    `syn-account-shell` "mi aprendizaje" (cursos · progreso · rutas) → SH-10
 *    `syn-credential-wallet` certificado verificable.
 *  - **INSTRUCTOR (role-switch):** SH-5 `syn-console-shell` (mis cursos · alumnos ·
 *    ingresos · Q&A dashboard · performance) + SH-6 `syn-authoring-wizard`
 *    crear/editar curso (datos→currículum builder→precio→publicar).
 *
 * The academy speaks the LMS's course/module/lesson/progress language on the
 * catalogue + classroom side, but funnels enrolment into the engine's
 * vertical-agnostic <c>SessionItem[]</c> cart behind a single <c>Pricing</c>, then
 * one checkout — exactly the storefront's <c>seleccionar → pagar → confirmar</c>.
 * Here a cart line is the chosen course+plan and "confirmed" means **matrícula
 * activa** (the classroom unlocks). Free courses skip payment (enroll directo).
 *
 * Pure TS (no Angular imports besides the engine's `SessionItemKind` type) so it
 * can be shared, serialised, and unit-tested.
 */

import type { SessionItemKind } from '@synergos/transaction-engine';

/** The flow id the engine routes on — one strategy owns it. */
export const ACADEMY_FLOW = 'academy';

/** Every academy cart line is a `course` kind for the engine. */
export const ACADEMY_KIND: SessionItemKind = 'course';

/**
 * Por dónde se matricula (010-educacion-matricula): la `puerta` —el flujo `educacion.matricula`, con sesión— o la
 * `directa` —la ruta de la academia, la de siempre—. Lo DECLARA el CMS en `enrollmentPath`.
 */
export type CaminoDeLaMatricula = 'puerta' | 'directa';

/** Which cara of the app the user is on (role-switch). */
export type AcademyRole = 'student' | 'instructor';

/**
 * The high-level phase / route within the ALUMNO cara (drives the hash router
 * `#/academy/...`).
 */
export type AcademyView =
  | 'catalog' // SH-1 search + facets listing (home del dominio)
  | 'course' // SH-2 course PDD (currículum · instructor · planes)
  | 'checkout' // SH-3 enrolment wizard (plan → datos → revisar)
  | 'enrolled' // post-enrolment success bridge → aula
  | 'classroom' // the aula / course player (gated)
  | 'learning' // SH-4 "mi aprendizaje": cursos · progreso · rutas
  | 'certificate'; // SH-10 verifiable credential wallet at 100%

/**
 * The section within the INSTRUCTOR cara. Rendered inside the SH-5 console-shell
 * as its active section; `create` swaps to the SH-6 authoring wizard.
 */
export type InstructorView =
  | 'courses' // mis cursos (tabla + KPIs)
  | 'students' // alumnos matriculados (tabla)
  | 'qa' // Q&A dashboard (cola de preguntas)
  | 'moderation' // cola de opiniones: pendientes y reportadas (#31)
  | 'performance' // performance / ingresos (KPIs + reporte)
  | 'create'; // SH-6 authoring wizard: crear/editar curso

/** The enrolment checkout wizard step. */
export type EnrollStep = 'plan' | 'student' | 'review';

/** Course difficulty level — a canonical LMS facet. */
export type CourseLevel = 'beginner' | 'intermediate' | 'advanced';

/** Catalogue sort options. Maps 1:1 to the API `sort` query param. */
export type AcademySortKey = 'relevance' | 'price-asc' | 'price-desc' | 'rating' | 'newest';

// ─── Catalogue: courses ──────────────────────────────────────────────────────

/**
 * One course card / summary as returned by `GET /api/academy/courses`. `amount` is
 * in **major units** of `currency` (es-CO formatted in the view); the engine cart
 * stores minor units. `amount === 0` marks a free course (enroll directo).
 */
export interface AcademyCourse {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  /** Lead price (cheapest plan) in major units. `0` → gratis. */
  readonly amount: number;
  /** Optional pre-discount price (struck through) in major units. */
  readonly listAmount?: number;
  readonly currency: string;
  readonly category: string;
  readonly level: CourseLevel;
  /** Total course duration in minutes. */
  readonly durationMinutes: number;
  readonly lessonCount: number;
  readonly rating: number;
  readonly studentCount: number;
  readonly instructorName: string;
  /** Cover image URL (optional — view degrades to a placeholder). */
  readonly cover: string;
  /** Short freeform chips (e.g. "Certificado", "Acceso de por vida"). */
  readonly badges: readonly string[];
}

/** A single lesson within a section — the smallest curriculum unit. */
export interface AcademyLesson {
  readonly id: string;
  readonly title: string;
  /** Lesson kind drives the curriculum icon. */
  readonly kind: LessonKind;
  /** Lesson length in minutes. */
  readonly durationMinutes: number;
  /** Streaming/embed reference for the video player (oembed/MediaPicker URL). */
  readonly videoRef: string;
  /** Editorial body / transcript (shape of a `postPage` — polymorphic with Blogs). */
  readonly body: string;
  /** Free preview lesson (playable before enrolling). */
  readonly preview: boolean;
  /** Downloadable resources attached to this lesson. */
  readonly resources: readonly LessonResource[];
  /** Whether this lesson accepts an assignment submission. */
  readonly allowAssignment: boolean;
}

/** Lesson media kind — maps to the curriculum row icon. */
export type LessonKind = 'video' | 'reading' | 'quiz' | 'assignment';

/** A downloadable resource (PDF, dataset, slides) for a lesson. */
export interface LessonResource {
  readonly id: string;
  readonly title: string;
  readonly url: string;
  /** Coarse type label shown as a chip ("PDF", "ZIP", "XLSX"). */
  readonly fileType: string;
  /** Human-readable size ("2.4 MB"). */
  readonly size: string;
}

/** A curriculum section grouping ordered lessons. */
export interface AcademySection {
  readonly id: string;
  readonly title: string;
  readonly lessons: readonly AcademyLesson[];
}

/** A price/access plan for a course (contado, premium con mentoría, …). */
export interface AcademyPlan {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  /** Total price for this plan in major units. `0` → gratis. */
  readonly amount: number;
  /** Optional installment hint, already formatted by the API ("4 x $120.000"). */
  readonly installments?: string;
  /**
   * Cuántas cuotas declara el plan (`installmentCount` del servidor). Con más de una es el plan financiado, que la ficha
   * NO ofrece por ningún camino: se cobra el total de una vez y la capacidad de pagos no sabe de cuotas (D-010-P1).
   */
  readonly cuotas?: number;
  /** Bullet perks for the plan card. */
  readonly perks: readonly string[];
  /** Highlight the recommended plan. */
  readonly featured: boolean;
}

/** The course author/instructor (shape of the Blogs author — polymorphic). */
export interface AcademyInstructor {
  readonly name: string;
  readonly headline: string;
  readonly bio: string;
  readonly avatar: string;
  readonly courseCount: number;
  readonly studentCount: number;
  readonly rating: number;
}

/** The full course-page payload as returned by `GET /api/academy/course/{id}`. */
export interface CourseDetail {
  readonly course: AcademyCourse;
  readonly description: string;
  /** "Lo que aprenderás" bullets. */
  readonly outcomes: readonly string[];
  readonly sections: readonly AcademySection[];
  readonly plans: readonly AcademyPlan[];
  readonly instructor: AcademyInstructor;
  /** Las opiniones de quienes ya cursaron (#28). Vacío = todavía no hay. */
  readonly reviews: readonly CourseReview[];
  /**
   * El resumen YA calculado por el servidor: promedio, conteo, distribución y los
   * criterios propios de un curso. No se calcula en el cliente porque con la lista
   * paginada el promedio de lo que se ve no es el promedio real.
   */
  readonly reviewSummary: CourseReviewSummary | null;
  /**
   * Si ESTE estudiante puede opinar. Lo decide el SERVIDOR con el mismo gate que
   * aplica el POST (matriculado en este curso). **No se deduce acá**: deducirlo
   * sería adivinar y ofrecer un formulario que va a rebotar — el mismo criterio
   * que `ProductDetail.canReview` de la Tienda.
   */
  readonly canReview: boolean;
  /**
   * Los criterios que se le PIDEN a quien opina, aunque nadie haya opinado
   * todavía (D-VERT-3.1c). Sin opiniones no hay `reviewSummary`, y si las
   * preguntas salieran sólo de él, el primero no podría calificarlos nunca.
   * Vacío = el servidor no los declara (y se cae a los del resumen).
   */
  readonly reviewCriteria: readonly CourseReviewPrompt[];
}

/** Una opinión de un curso. */
export interface CourseReview {
  readonly id: string;
  readonly author: string;
  /** 1..5. */
  readonly rating: number;
  readonly title: string;
  readonly body: string;
  /** Ya formateada por el servidor. */
  readonly date: string;
  /** Cursó de verdad. Lo afirma el servidor. */
  readonly verified: boolean;
  /** Respuesta del docente, si la hay. */
  readonly reply?: string;
}

/** Un tramo de la distribución por estrella. */
export interface CourseReviewBar {
  readonly stars: number;
  readonly count: number;
}

/**
 * Un criterio propio de un curso, ya promediado. `score` nulo: nadie lo calificó
 * todavía, y se pinta «Sin puntaje», nunca 0 (D-VERT-3.1c).
 */
export interface CourseReviewCriterion {
  readonly id: string;
  readonly label: string;
  readonly score: number | null;
}

/** Un criterio que se le pide a quien opina: el gemelo de entrada de `CourseReviewCriterion`. */
export interface CourseReviewPrompt {
  readonly id: string;
  readonly label: string;
}

export interface CourseReviewSummary {
  readonly average: number;
  readonly count: number;
  readonly distribution: readonly CourseReviewBar[];
  /** Claridad, utilidad, ritmo… lo que este dominio califica además de la nota. */
  readonly criteria: readonly CourseReviewCriterion[];
}

/** Lo que el estudiante escribe. El autor lo pone el servidor desde la sesión. */
export interface CourseReviewSubmission {
  readonly rating: number;
  readonly title: string;
  readonly body: string;
  /** `criterioId → 1..5`. */
  readonly criteria: Readonly<Record<string, number>>;
}

/**
 * Resultado del envío. Tipado y **sin degradar a mock**: fingir una escritura que
 * no ocurrió es peor que el error (ADR 0112, y la regla 4 de `CLAUDE.md`). El
 * endpoint todavía no existe, así que hoy esto devuelve `failed` — y eso es la
 * verdad, no un placeholder.
 */
export type CourseReviewResult =
  | {
      readonly ok: true;
      /**
       * Quedó ENCOLADA para revisión del docente, no publicada (#31). Sale de un
       * `202 Accepted`: `response.ok` es cierto para todo 2xx, así que sin este
       * campo el acuse decía «ya está publicada» y recargaba una lista donde la
       * reseña no está — el defecto #26 con la prueba en la misma pantalla.
       */
      readonly pending: boolean;
    }
  | {
      readonly ok: false;
      readonly reason: 'unauthenticated' | 'not-student' | 'invalid' | 'failed';
    };

/** Resultado de reportar una reseña (#31). `already-reported` no es un fallo. */
export type CourseReviewReportResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly reason: 'unauthenticated' | 'already-reported' | 'not-found' | 'failed';
    };

// ─── Catalogue search ────────────────────────────────────────────────────────

/** A facet group (escuela/categoría · nivel · precio) with selectable values. */
export interface AcademyFacet {
  /** Stable key used in the search query. */
  readonly key: string;
  readonly label: string;
  readonly values: readonly AcademyFacetValue[];
  /**
   * Cómo se comporta la faceta al filtrar, como en `DiscoveryFacet`. Las que viajan de a
   * un valor al backend se declaran `SingleSelect` para que el shell pinte radios y no
   * casillas (#18) — prometer multi-selección y mandar uno devolvía menos de lo pedido.
   */
  readonly kind?: string;
}

/** One selectable value within a facet group, with a result count. */
export interface AcademyFacetValue {
  readonly value: string;
  readonly label: string;
  readonly count: number;
}

/** `GET /api/academy/courses` response (faceted). */
export interface CatalogResult {
  readonly courses: readonly AcademyCourse[];
  readonly facets: readonly AcademyFacet[];
  readonly total: number;
}

/** The active query the catalogue drives the search with. */
export interface CatalogCriteria {
  readonly q: string;
  readonly category: string;
  /** Empty string means "all levels". */
  readonly level: CourseLevel | '';
  /** Price bracket facet value (empty = any). */
  readonly price: string;
  readonly sort: AcademySortKey;
}

// ─── Enrolment / checkout contract (API) ─────────────────────────────────────

/** Student contact captured once for the enrolment. */
export interface AcademyStudent {
  readonly name: string;
  readonly email: string;
}

/**
 * `POST /api/academy/enroll` response. A paid course opens one PSP session; a free
 * course short-circuits to `{ enrolled: true, enrollmentId }` (modelled here as
 * `free: true`).
 *
 * **En la rama gratis `orderRef` va VACÍO y `enrollmentId` es obligatorio** — la
 * matrícula ya está activa y nunca pasa por `POST /confirm` (CMS#117). Un `orderRef`
 * inventado para esa rama sólo servía para pedirle al borde que confirmara una orden
 * que no existe.
 */
export interface EnrollResult {
  /** Referencia de la orden a capturar. Vacía cuando `free` es `true`. */
  readonly orderRef: string;
  readonly paymentSessionId: string;
  readonly amount: number;
  readonly currency: string;
  /** `true` when the course was free → no payment, enrolment already active. */
  readonly free: boolean;
  /** El id que emitió el borde. Presente siempre que `free` sea `true`. */
  readonly enrollmentId?: string;
}

/** `POST /api/academy/confirm` response — the matrícula activated. */
export interface EnrollConfirmation {
  readonly status: string;
  readonly enrollmentId: string;
}

// ─── Progress contract (API) ─────────────────────────────────────────────────

/** `GET /api/academy/progress` response — the student's course progress. */
export interface CourseProgress {
  readonly completedLessonIds: readonly string[];
  /** Percent complete (0–100). */
  readonly percent: number;
}

/** `POST /api/academy/progress` response — recomputed percent after a mark. */
export interface ProgressUpdate {
  readonly percent: number;
}

// ─── Mi aprendizaje (SH-4 account) ───────────────────────────────────────────

/**
 * One enrolled course row in "mi aprendizaje" (SH-4 inbox). Aggregates the course
 * summary with the student's live progress so the account timeline can render the
 * continue-learning CTA and the completion state.
 */
export interface EnrolledCourse {
  readonly enrollmentId: string;
  readonly course: AcademyCourse;
  /** Percent complete (0–100). */
  readonly percent: number;
  /** Total lessons in the course (denominator of the progress bar). */
  readonly lessonCount: number;
  /** Lessons already completed. */
  readonly completedCount: number;
  /**
   * ISO date of the last activity (drives "última actividad"), o `null` si el servidor no lo
   * dice: entonces no se pinta. El cliente ponía el día de hoy —en UTC—.
   */
  readonly lastActivityAt: string | null;
  /** `true` once progress reaches 100% (certificate available). */
  readonly completed: boolean;
}

/**
 * A learning path (ruta) — an ordered curated set of courses toward a goal
 * (e.g. "Ruta Full-Stack"). Rendered as a custom section of SH-4.
 */
export interface LearningPath {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  /** Course ids that make up the path (order = sequence). */
  readonly courseIds: readonly string[];
  /** Percent of the path completed (0–100). */
  readonly percent: number;
}

/**
 * `GET /api/academy/learning` — el expediente del alumno.
 *
 * **Tres estados y no dos**, porque «no tienes cursos» y «no pudimos leerlos» no se
 * pueden pintar igual, y el sitio donde vive esa diferencia es el TIPO (regla 15 del
 * `CLAUDE.md`, escrita con el EHR y aplicada aquí a una colección).
 *
 * Con la forma anterior —dos listas y nada más— el estado vacío honesto era
 * INALCANZABLE: el normalizador devolvía `null` para dos listas vacías y el cliente
 * lo leía como fallo, así que el alumno recién llegado caía al mock y veía tres
 * cursos que nunca compró con el cartel de «datos de ejemplo» encendido. El peor
 * usuario posible para una mentira: el que estrena la pantalla.
 *
 * `anon` es su propio estado y no un error: el borde toma al alumno de la SESIÓN
 * (cerró un IDOR haciéndolo, CMS#102) y contesta 401 al anónimo. Un invitado que ve
 * cursos de ejemplo cree que tiene matrículas.
 */
export type LearningResult =
  | {
      readonly status: 'ok';
      readonly enrollments: readonly EnrolledCourse[];
      /**
       * Sale SIEMPRE vacío y es deliberado del borde: una ruta es una colección
       * curada que no existe en ningún seam. Vacío → la sección no se pinta.
       */
      readonly paths: readonly LearningPath[];
      /**
       * Cuántas matrículas de la puerta de cada curso le devolvió el personal al alumno (010-P2 B), por id de curso: la
       * llave de una matrícula nueva se numera con ellas. Sin devoluciones, vacío.
       */
      readonly devueltas?: Readonly<Record<string, number>>;
    }
  | { readonly status: 'anon' }
  | { readonly status: 'unreadable' };

// ─── Classroom Q&A (polymorphic with Blogs comments) ─────────────────────────

/**
 * A lesson Q&A entry. Mirrors the comments engine that already operates on any
 * node — here the "node" is the lesson. Kept local so the module builds offline;
 * the real wiring mounts `<synergos-comments-widget>` against the lesson nodeKey.
 */
export interface LessonQuestion {
  readonly id: string;
  readonly author: string;
  readonly question: string;
  readonly answer?: string;
  readonly date: string;
}

// ─── Assignment submission ───────────────────────────────────────────────────

/** State of the student's assignment submission for a lesson. */
export type SubmissionStatus = 'none' | 'submitted' | 'graded';

/** A local, optimistic assignment submission record. */
export interface AssignmentSubmission {
  readonly lessonId: string;
  readonly fileName: string;
  readonly status: SubmissionStatus;
  readonly grade?: string;
  readonly feedback?: string;
}

// ─── Certificate (SH-10 credential wallet) ───────────────────────────────────

/** The certificate issued when progress reaches 100%. */
export interface Certificate {
  readonly id: string;
  readonly studentName: string;
  readonly courseTitle: string;
  /**
   * Cuándo se emitió, o `null` si el servidor no lo dice: la credencial no lleva «Emitido».
   * El cliente ponía «ahora», y un certificado viejo salía emitido hoy.
   */
  readonly issuedAt: string | null;
  readonly verifyUrl: string;
  /** Human credential (hours, level) for the wallet detail rows. */
  readonly credentialLine?: string;
}

// ─── Instructor cara (SH-5 console + SH-6 authoring) ─────────────────────────

/** One course row in the instructor console (SH-5 courses table). */
export interface InstructorCourse {
  readonly id: string;
  readonly title: string;
  /**
   * `null` = **no consta**, y no es lo mismo que «publicado».
   *
   * El normalizador resolvía `'published'` cuando la clave faltaba, así que la
   * omisión no degradaba: AFIRMABA. Un borrador se veía publicado en la consola de
   * quien lo escribió —que es justo quien decide si ya puede promocionarlo—. Es la
   * regla 15 sobre un enum en vez de sobre una lista.
   */
  readonly status: CourseStatus | null;
  readonly price: number;
  readonly currency: string;
  readonly studentCount: number;
  /** Aggregate rating (0–5). */
  readonly rating: number;
  /** Revenue attributed to this course, major units. */
  readonly revenue: number;
  readonly publishedAt: string;
}

/** Course lifecycle state (drives the console status pill). */
export type CourseStatus = 'published' | 'draft' | 'review';

/** One enrolled-student row in the instructor console (SH-5 students table). */
export interface InstructorStudent {
  readonly id: string;
  readonly name: string;
  /**
   * **NO hay correo, y es una decisión del TIPO** (CMS#107). El borde dejó de
   * emitirlo para que dejarlo fuera no fuera una convención que el próximo campo
   * olvida; aquí se quita por lo mismo. Mientras estuvo, la celda «Alumno» pintaba
   * una sub-línea vacía debajo de cada nombre.
   */
  readonly courseId: string;
  readonly courseTitle: string;
  /** Percent complete (0–100). */
  readonly percent: number;
  readonly enrolledAt: string;
  /**
   * La matrícula que el administrador puede devolver (010-P2 B). La decide el SERVIDOR —quien mira es `admin` y la
   * fila salió por la puerta con algo cobrado—; sin ella, la fila no ofrece «Devolver».
   */
  readonly matriculaDevolvible?: string;
}

/** One inbound question in the instructor Q&A dashboard (SH-5 qa queue). */
export interface InstructorQuestion {
  readonly id: string;
  readonly studentName: string;
  readonly courseTitle: string;
  readonly lessonTitle: string;
  readonly question: string;
  /** `true` once answered (drives the "pendiente/respondida" pill). */
  readonly answered: boolean;
  readonly createdAt: string;
}

/**
 * Una opinión esperando decisión del docente (#31).
 *
 * **Es la otra mitad del bucle.** Reportar sin cola no sirve de nada: el reporte
 * cae en un sitio que nadie mira. `Api.Moderation` guarda `Reporter` y `DecidedBy`
 * precisamente porque el bucle tiene dos extremos.
 */
export interface ModerationItem {
  readonly id: string;
  /** Quién la escribió. */
  readonly author: string;
  readonly courseTitle: string;
  readonly rating: number;
  readonly body: string;
  readonly createdAt: string;
  /**
   * Por qué está en la cola: `pending` = nunca se publicó; `reported` = está
   * pública y alguien avisó. **No son lo mismo y no se atienden igual**: una
   * reportada ya está haciendo daño, así que va primero.
   */
  readonly reason: 'pending' | 'reported';
  /** Cuántas personas la reportaron. `0` en las pendientes. */
  readonly reportCount: number;
}

/** Qué decidió el docente sobre una opinión en cola (#31). */
export type ModerationDecision = 'approve' | 'reject';

/**
 * Resultado de decidir. Tipado y **sin degradar a mock**: dejar una opinión
 * publicada creyendo que se rechazó es peor que el error (regla 4 de `CLAUDE.md`).
 */
export type ModerationDecisionResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly reason: 'unauthenticated' | 'forbidden' | 'already-decided' | 'failed';
    };

/**
 * `GET /api/academy/instructor/courses?instructor=` response — the instructor's
 * operational view (cursos + alumnos + Q&A) for the SH-5 console.
 */
export interface InstructorDeskResult {
  readonly courses: readonly InstructorCourse[];
  readonly students: readonly InstructorStudent[];
  readonly questions: readonly InstructorQuestion[];
  /** La cola de moderación (#31). Vacía = nada que decidir. */
  readonly moderation: readonly ModerationItem[];
  /** Aggregate metrics for the performance KPIs. */
  readonly totalStudents: number;
  readonly totalRevenue: number;
  /** Aggregate rating across all courses (0–5). */
  readonly averageRating: number;
}

/** `POST /api/academy/course` request body (the SH-6 wizard's published draft). */
export interface CreateCourseRequest {
  readonly title: string;
  readonly subtitle: string;
  readonly category: string;
  readonly level: CourseLevel;
  readonly price: number;
  /** Curriculum module titles authored in the builder (one lesson per module seed). */
  readonly modules: readonly string[];
}

/**
 * `POST /api/academy/course` response — the created course's id + status.
 *
 * `persisted` es lo que distingue «el servidor lo creó» de «no se pudo». Una
 * ESCRITURA no se degrada a mock (regla 4 de `CLAUDE.md`): quien llama tiene que
 * poder decirle al instructor que su curso NO quedó publicado, en vez de pintarle
 * un id inventado que no existe en ninguna parte.
 */
export interface CreateCourseResult {
  readonly id: string;
  /**
   * `false` cuando el POST no llegó o el servidor no lo confirmó.
   *
   * **No hay `status` aquí**: `PublishCourseResponse` emite `{ courseId }` y nada
   * más, así que el campo salía siempre de un valor por defecto —`'published'`— que
   * nadie leía. Un campo que nadie lee y que afirma algo que el borde no dijo es la
   * próxima mentira esperando a que alguien lo pinte.
   */
  readonly persisted: boolean;
}
