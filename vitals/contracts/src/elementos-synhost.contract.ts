// ─── Lo que viaja a cada elemento con resolver tipado (ADR 0135) ─────────────
// GENERADO por tools/contrato-synhost.mjs desde el repo del CMS:
//   Synergos.CMS.Web/docs/contracts/elementos-synhost.json
// que a su vez GENERA `ContratoSynHostTests` de los records [ElementoSynHost].
// NO se edita a mano. Regenerar: `node tools/contrato-synhost.mjs` · comprobar: `--check`.
//
// El sanitizador de cada elemento se tipa con su interfaz: leer una clave que el CMS
// no manda NO COMPILA. Y `contrato-synhost.spec.ts` lo ejecuta con el `ejemplo`, que es
// el `config` EXACTO que emite la vista: una clave que viaja y nadie lee se pone roja.

/** Lo que el emitter del CMS añade a TODO `config`, fuera del record: la cultura de la petición. */
export interface EnvolturaSynHost {
  readonly culture: string;
}

/** Las claves de la envoltura: viajan siempre y no las declara ningún record. */
export const CLAVES_DE_ENVOLTURA_SYNHOST: readonly (keyof EnvolturaSynHost)[] = ["culture"];

/** Un prevalor que el editor elige, y lo que de él llega al elemento DESPUÉS del resolver (`null`: nada). */
export interface ValorDeSelectorSynHost {
  readonly editor: string;
  readonly viaja: string | null;
}

/**
 * Un selector del ElementType (desplegable, radios, casillas) y dónde cae en el `config`:
 * `'position'`, `'platforms[]'`, `'toasts[].variant'`; `null` si no llega al elemento (CMS#181).
 */
export interface SelectorSynHost {
  readonly propiedad: string;
  readonly dataType: string;
  readonly multiple: boolean;
  readonly campo: string | null;
  readonly valores: readonly ValorDeSelectorSynHost[];
  /** Elige DATOS (la fuente de un listado), no vocabulario: el gate no lo cruza (CMS#196). */
  readonly deDatos?: true;
}

/** Un elemento con contrato: quién es, qué campos viajan y un `config` real de su vista. */
export interface ElementoSynHost<T> {
  readonly nombre: string;
  readonly tipo: 'pieza' | 'funcionalidad';
  readonly record: string;
  readonly diccionario: readonly string[];
  /** Las claves de uSync de esas secciones (ADR 0136): las únicas que el elemento puede pedir con `t()`. */
  readonly claves: readonly string[];
  readonly campos: readonly (keyof T & string)[];
  /** Por cada campo que es una lista de records, los campos de sus ítems. */
  readonly listas: Readonly<Partial<Record<keyof T & string, readonly string[]>>>;
  /** Lo que el editor puede elegir en sus selectores, pasado por el resolver (CMS#181). */
  readonly selectores: readonly SelectorSynHost[];
  readonly ejemplo: T & EnvolturaSynHost;
}

/** Parte de un record de `ElementoSynHost` (C#: AccordionSection). */
export interface AccordionSection {
  readonly title: string;
  readonly body?: string;
}

/** Parte de un record de `ElementoSynHost` (C#: AppDelLanzador). */
export interface AppDelLanzador {
  readonly name: string;
  readonly id?: string;
  readonly tagline?: string;
  readonly icon?: string;
  readonly status?: string;
  readonly industry?: string;
  readonly persona?: string;
  readonly capabilities?: readonly string[];
  readonly url?: string;
  readonly demoMode?: string;
}

/** Parte de un record de `ElementoSynHost` (C#: AvatarGroupMember). */
export interface AvatarGroupMember {
  readonly name?: string;
  readonly src?: string;
}

/** Parte de un record de `ElementoSynHost` (C#: BadgeGroupItem). */
export interface BadgeGroupItem {
  readonly label: string;
  readonly tone?: string;
  readonly icon?: string;
}

/** Parte de un record de `ElementoSynHost` (C#: BreadcrumbStep). */
export interface BreadcrumbStep {
  readonly label: string;
  readonly href?: string;
}

/** Parte de un record de `ElementoSynHost` (C#: CampoDelFormulario). */
export interface CampoDelFormulario {
  readonly name: string;
  readonly label: string;
  readonly type: string;
  readonly required: boolean;
  readonly placeholder?: string;
  readonly helpText?: string;
  readonly options?: readonly string[];
}

/** Parte de un record de `ElementoSynHost` (C#: CarouselSlide). */
export interface CarouselSlide {
  readonly src: string;
  readonly alt?: string;
  readonly label?: string;
  readonly linkUrl?: string;
}

/** Parte de un record de `ElementoSynHost` (C#: ChartBarEntry). */
export interface ChartBarEntry {
  readonly label: string;
  readonly value: number;
}

/** Parte de un record de `ElementoSynHost` (C#: ColorSwatchesItem). */
export interface ColorSwatchesItem {
  readonly color: string;
  readonly label?: string;
}

/** Parte de un record de `ElementoSynHost` (C#: DatoDeLaFila). */
export interface DatoDeLaFila {
  readonly label: string;
  readonly value: string;
}

/** Parte de un record de `ElementoSynHost` (C#: DropdownOption). */
export interface DropdownOption {
  readonly value: string;
  readonly label: string;
  readonly href?: string;
}

/** Parte de un record de `ElementoSynHost` (C#: FilaDelListado). */
export interface FilaDelListado {
  readonly id: string;
  readonly title: string;
  readonly href?: string;
  readonly image?: string;
  readonly imageAlt?: string;
  readonly badge?: string;
  readonly specs?: readonly DatoDeLaFila[];
}

/** Parte de un record de `ElementoSynHost` (C#: FiltroFijo). */
export interface FiltroFijo {
  readonly campo: string;
  readonly valor: string;
}

/** Parte de un record de `ElementoSynHost` (C#: LightboxGalleryImage). */
export interface LightboxGalleryImage {
  readonly src: string;
  readonly thumb?: string;
  readonly alt?: string;
  readonly caption?: string;
}

/** Parte de un record de `ElementoSynHost` (C#: MapPinItem). */
export interface MapPinItem {
  readonly lat: number;
  readonly lng: number;
  readonly label?: string;
  readonly description?: string;
}

/** Parte de un record de `ElementoSynHost` (C#: NotificationToastSeed). */
export interface NotificationToastSeed {
  readonly message: string;
  readonly variant?: string;
}

/** Parte de un record de `ElementoSynHost` (C#: PasoDelFormulario). */
export interface PasoDelFormulario {
  readonly title: string;
  readonly fields: readonly CampoDelFormulario[];
  readonly description?: string;
}

/** Parte de un record de `ElementoSynHost` (C#: RutaDeUnaVista). */
export interface RutaDeUnaVista {
  readonly vista: string;
  readonly url: string;
}

/** Parte de un record de `ElementoSynHost` (C#: SelectMultiItem). */
export interface SelectMultiItem {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean;
}

/** Parte de un record de `ElementoSynHost` (C#: ServicioReservable). */
export interface ServicioReservable {
  readonly id: string;
  readonly nombre: string;
  readonly duracionMinutos: number;
  readonly dias: readonly string[];
  readonly abre: string;
  readonly cierra: string;
  readonly plazoCancelacionHoras: number;
}

/** Parte de un record de `ElementoSynHost` (C#: StepperItem). */
export interface StepperItem {
  readonly title: string;
  readonly description?: string;
  readonly id?: string;
}

/** Parte de un record de `ElementoSynHost` (C#: TabsItem). */
export interface TabsItem {
  readonly label: string;
  readonly id?: string;
  readonly content?: string;
  readonly disabled?: boolean;
}

/** Parte de un record de `ElementoSynHost` (C#: TimelineEntry). */
export interface TimelineEntry {
  readonly date?: string;
  readonly title?: string;
  readonly body?: string;
}

/** Parte de un record de `ElementoSynHost` (C#: TimelineHorizontalItem). */
export interface TimelineHorizontalItem {
  readonly time: string;
  readonly title: string;
  readonly track?: string;
  readonly description?: string;
}

/** Parte de un record de `ElementoSynHost` (C#: TourGuideStep). */
export interface TourGuideStep {
  readonly target?: string;
  readonly title?: string;
  readonly body?: string;
  readonly placement?: string;
}

/** Parte de un record de `ElementoSynHost` (C#: TreeViewNode). */
export interface TreeViewNode {
  readonly label: string;
  readonly children?: readonly TreeViewNode[];
  readonly id?: string;
  readonly href?: string;
  readonly icon?: string;
  readonly expanded?: boolean;
}

/** <synergos-academy> · funcionalidad · diccionario: Academy.Enrollment */
export interface AcademyProps {
  /** contenido */
  readonly heading?: string;
  /** contenido */
  readonly subheading?: string;
  /** negocio */
  readonly apiBase: string;
  /** negocio */
  readonly enrollmentPath: string;
  /** sitio */
  readonly cabecera?: string;
}

/** <synergos-accordion> · pieza */
export interface AccordionProps {
  /** contenido */
  readonly items?: readonly AccordionSection[];
  /** decision */
  readonly allowMultiple?: boolean;
}

/** <synergos-agenda> · funcionalidad · diccionario: Booking.Agenda */
export interface AgendaProps {
  /** contenido */
  readonly heading?: string;
  /** contenido */
  readonly subheading?: string;
  /** contenido */
  readonly servicios?: readonly ServicioReservable[];
  /** negocio */
  readonly camino: string;
  /** negocio */
  readonly zona: string;
  /** sesion */
  readonly acceso: string;
  /** decision */
  readonly headingLevel?: number;
}

/** <synergos-alquiler> · funcionalidad · diccionario: Alquiler */
export interface AlquilerProps {
  /** contenido */
  readonly heading?: string;
  /** contenido */
  readonly subheading?: string;
  /** decision */
  readonly category?: string;
  /** negocio */
  readonly apiBase: string;
  /** negocio */
  readonly rentalPath: string;
  /** decision */
  readonly headingLevel?: number;
}

/** <synergos-app-launcher> · funcionalidad · diccionario: AppLauncher, Common.States */
export interface AppLauncherProps {
  /** contenido */
  readonly title?: string;
  /** contenido */
  readonly subtitle?: string;
  /** contenido */
  readonly apps?: readonly AppDelLanzador[];
}

/** <synergos-audio-player> · pieza · diccionario: Media, Audio */
export interface AudioPlayerProps {
  /** contenido */
  readonly audioFile?: string;
  /** contenido */
  readonly trackTitle?: string;
  /** contenido */
  readonly artistName?: string;
}

/** <synergos-avatar> · pieza · diccionario: Avatar */
export interface AvatarProps {
  /** contenido */
  readonly src?: string;
  /** contenido */
  readonly alt?: string;
}

/** <synergos-avatar-group> · pieza · diccionario: AvatarGroup, Avatar */
export interface AvatarGroupProps {
  /** contenido */
  readonly avatars?: readonly AvatarGroupMember[];
  /** decision */
  readonly maxVisible?: number;
  /** contenido */
  readonly label?: string;
}

/** <synergos-badge-group> · pieza · diccionario: BadgeGroup */
export interface BadgeGroupProps {
  /** contenido */
  readonly badges?: readonly BadgeGroupItem[];
  /** decision */
  readonly layout?: string;
}

/** <synergos-blogs> · funcionalidad · diccionario: Blogs.Comentarios, Blogs.Moderacion, Blogs.Red */
export interface BlogsProps {
  /** contenido */
  readonly heading?: string;
  /** contenido */
  readonly subheading?: string;
  /** negocio */
  readonly apiBase: string;
  /** negocio */
  readonly lecturasBase: string;
  /** negocio */
  readonly moderacionBase: string;
  /** decision */
  readonly vista?: string;
  /** decision */
  readonly filtros: readonly FiltroFijo[];
  /** sitio */
  readonly rutas: readonly RutaDeUnaVista[];
}

/** <synergos-booking-wizard> · funcionalidad · diccionario: Travel.Booking */
export interface BookingWizardProps {
  /** contenido */
  readonly destinationLabel?: string;
  /** negocio */
  readonly apiBase: string;
  /** negocio */
  readonly bookingPath: string;
  /** contenido */
  readonly stay?: string;
}

/** <synergos-breadcrumb> · pieza · diccionario: Nav.Breadcrumb */
export interface BreadcrumbProps {
  /** contenido */
  readonly items?: readonly BreadcrumbStep[];
}

/** <synergos-carousel> · pieza · diccionario: Slider */
export interface CarouselProps {
  /** contenido */
  readonly slides?: readonly CarouselSlide[];
  /** decision */
  readonly autoplay?: boolean;
  /** decision */
  readonly interval?: number;
}

/** <synergos-chart-bar> · pieza · diccionario: ChartBar */
export interface ChartBarProps {
  /** contenido */
  readonly title?: string;
  /** decision */
  readonly orientation?: string;
  /** contenido */
  readonly data?: readonly ChartBarEntry[];
}

/** <synergos-color-picker> · pieza · diccionario: ColorPicker */
export interface ColorPickerProps {
  /** contenido */
  readonly label?: string;
  /** decision */
  readonly initialColor?: string;
  /** contenido */
  readonly palette?: readonly string[];
}

/** <synergos-color-swatches> · pieza · diccionario: ColorSwatches */
export interface ColorSwatchesProps {
  /** contenido */
  readonly swatches?: readonly ColorSwatchesItem[];
  /** decision */
  readonly shape?: string;
}

/** <synergos-cookie-consent> · pieza · diccionario: Cookie */
export interface CookieConsentProps {
  /** contenido */
  readonly bannerText?: string;
  /** contenido */
  readonly acceptLabel?: string;
  /** contenido */
  readonly rejectLabel?: string;
  /** contenido */
  readonly settingsLabel?: string;
  /** contenido */
  readonly policyLink?: string;
  /** contenido */
  readonly policyLabel?: string;
}

/** <synergos-countdown-clock> · pieza · diccionario: Countdown */
export interface CountdownClockProps {
  /** contenido */
  readonly targetDate?: string;
}

/** <synergos-countdown-digital> · pieza · diccionario: Countdown */
export interface CountdownDigitalProps {
  /** contenido */
  readonly targetDate?: string;
  /** decision */
  readonly showLabels?: boolean;
  /** decision */
  readonly style?: string;
}

/** <synergos-data-grid> · pieza · diccionario: DataGrid */
export interface DataGridProps {
  /** contenido */
  readonly rows?: readonly FilaDelListado[];
}

/** <synergos-dropdown> · pieza · diccionario: Dropdown, Common.States */
export interface DropdownProps {
  /** contenido */
  readonly triggerLabel?: string;
  /** contenido */
  readonly options?: readonly DropdownOption[];
  /** decision */
  readonly selectedValue?: string;
  /** decision */
  readonly searchable?: boolean;
}

/** <synergos-ehr> · funcionalidad · diccionario: Health.Appointment, Health.Consent, Health.Record */
export interface EhrProps {
  /** negocio */
  readonly apiBase: string;
  /** negocio */
  readonly lecturasBase: string;
  /** negocio */
  readonly appointmentPath: string;
  /** negocio */
  readonly zona: string;
  /** negocio */
  readonly historiaBase: string;
  /** negocio */
  readonly devolucionTotalHoras: number;
  /** negocio */
  readonly devolucionParcialHoras: number;
  /** negocio */
  readonly devolucionParcialPorcentaje: number;
  /** sesion */
  readonly sinSesion: boolean;
  /** decision */
  readonly headingLevel?: number;
}

/** <synergos-eventos> · funcionalidad · diccionario: Events.Sale, Events.Purchase */
export interface EventosProps {
  /** contenido */
  readonly heading?: string;
  /** contenido */
  readonly subheading?: string;
  /** decision */
  readonly role?: string;
  /** negocio */
  readonly apiBase: string;
  /** negocio */
  readonly feePercent: number;
  /** negocio */
  readonly platformFeePercent: number;
  /** negocio */
  readonly purchasePath: string;
  /** sitio */
  readonly cabecera?: string;
}

/** <synergos-fab> · pieza · diccionario: Fab */
export interface FabProps {
  /** decision */
  readonly iconKey?: string;
  /** contenido */
  readonly actionLink?: string;
  /** decision */
  readonly target?: string;
  /** decision */
  readonly position?: string;
  /** contenido */
  readonly label?: string;
}

/** <synergos-form-stepper> · funcionalidad · diccionario: Form.Messages, Form.Actions, Form.Validation.Required, Form.Placeholders.SelectOption, Form.Submit */
export interface FormStepperProps {
  /** contenido */
  readonly formKey?: string;
  /** contenido */
  readonly steps?: readonly PasoDelFormulario[];
  /** decision */
  readonly allowSkip?: boolean;
  /** negocio */
  readonly apiBase: string;
  /** negocio */
  readonly honeypotField: string;
  /** negocio */
  readonly prefillFromQuery?: readonly string[];
}

/** <synergos-gov> · funcionalidad · diccionario: Gov.Tramite */
export interface GovProps {
  /** contenido */
  readonly heading?: string;
  /** contenido */
  readonly subheading?: string;
  /** negocio */
  readonly apiBase: string;
  /** negocio */
  readonly camino: string;
  /** sitio */
  readonly cabecera?: string;
}

/** <synergos-hero-banner> · pieza · diccionario: Synhost.Hero */
export interface HeroBannerProps {
  /** contenido */
  readonly title?: string;
  /** contenido */
  readonly subtitle?: string;
  /** contenido */
  readonly media?: string;
  /** contenido */
  readonly mediaAlt?: string;
  /** contenido */
  readonly ctaLabel?: string;
  /** contenido */
  readonly ctaLink?: string;
}

/** <synergos-icon-label> · pieza */
export interface IconLabelProps {
  /** decision */
  readonly iconName?: string;
  /** contenido */
  readonly labelText?: string;
}

/** <synergos-kpi-card> · pieza · diccionario: Synhost.Kpi */
export interface KpiCardProps {
  /** contenido */
  readonly label?: string;
  /** contenido */
  readonly value?: string;
  /** decision */
  readonly trend?: string;
  /** contenido */
  readonly deltaLabel?: string;
  /** contenido */
  readonly period?: string;
}

/** <synergos-lightbox-gallery> · pieza · diccionario: Gallery */
export interface LightboxGalleryProps {
  /** contenido */
  readonly images?: readonly LightboxGalleryImage[];
  /** decision */
  readonly columns?: number;
}

/** <synergos-map-pin> · pieza · diccionario: Map, Common.Actions */
export interface MapPinProps {
  /** decision */
  readonly centerLat?: number;
  /** decision */
  readonly centerLng?: number;
  /** decision */
  readonly zoomLevel?: number;
  /** contenido */
  readonly pins?: readonly MapPinItem[];
}

/** <synergos-notification-toast> · pieza · diccionario: Notification */
export interface NotificationToastProps {
  /** contenido */
  readonly toasts?: readonly NotificationToastSeed[];
  /** decision */
  readonly durationMs?: number;
}

/** <synergos-progress-bar> · pieza · diccionario: ProgressBar */
export interface ProgressBarProps {
  /** contenido */
  readonly value?: number;
  /** decision */
  readonly max?: number;
  /** contenido */
  readonly label?: string;
}

/** <synergos-range-slider> · pieza · diccionario: RangeSlider */
export interface RangeSliderProps {
  /** contenido */
  readonly label?: string;
  /** decision */
  readonly min?: number;
  /** decision */
  readonly max?: number;
  /** decision */
  readonly step?: number;
  /** decision */
  readonly high?: number;
}

/** <synergos-rating-stars> · pieza · diccionario: Rating */
export interface RatingStarsProps {
  /** contenido */
  readonly value?: number;
  /** decision */
  readonly max?: number;
  /** contenido */
  readonly label?: string;
}

/** <synergos-realty> · funcionalidad · diccionario: Realty.Visit */
export interface RealtyProps {
  /** contenido */
  readonly heading?: string;
  /** contenido */
  readonly subheading?: string;
  /** negocio */
  readonly apiBase: string;
  /** negocio */
  readonly defaultRatePercent: number;
  /** negocio */
  readonly visitPath: string;
  /** negocio */
  readonly zonaHoraria: string;
}

/** <synergos-reserva> · funcionalidad · diccionario: Booking.Slot */
export interface ReservaProps {
  /** contenido */
  readonly heading?: string;
  /** contenido */
  readonly subheading?: string;
  /** contenido */
  readonly servicio?: ServicioReservable;
  /** contenido */
  readonly servicios?: readonly ServicioReservable[];
  /** contenido */
  readonly enlaceAlternativo?: string;
  /** negocio */
  readonly camino: string;
  /** negocio */
  readonly zona: string;
}

/** <synergos-rich-tooltip> · pieza · diccionario: Common.Actions */
export interface RichTooltipProps {
  /** contenido */
  readonly triggerText?: string;
  /** contenido */
  readonly body?: string;
  /** decision */
  readonly placement?: string;
}

/** <synergos-scroll-top> · pieza · diccionario: ScrollTop */
export interface ScrollTopProps {
  /** decision */
  readonly scrollThreshold?: number;
  /** decision */
  readonly position?: string;
  /** contenido */
  readonly label?: string;
}

/** <synergos-search-box> · pieza */
export interface SearchBoxProps {
  /** contenido */
  readonly placeholder?: string;
  /** decision */
  readonly submitToPage?: boolean;
}

/** <synergos-select-multi> · pieza · diccionario: SelectMulti, Common.States */
export interface SelectMultiProps {
  /** contenido */
  readonly label?: string;
  /** contenido */
  readonly options?: readonly SelectMultiItem[];
  /** decision */
  readonly maxSelections?: number;
}

/** <synergos-seller> · funcionalidad · diccionario: Seller.Operaciones */
export interface SellerProps {
  /** contenido */
  readonly heading?: string;
  /** contenido */
  readonly subheading?: string;
  /** negocio */
  readonly apiBase: string;
  /** negocio */
  readonly lecturasBase: string;
  /** negocio */
  readonly zonaHoraria: string;
  /** decision */
  readonly vista?: string;
  /** sitio */
  readonly rutas: readonly RutaDeUnaVista[];
}

/** <synergos-separator> · pieza */
export interface SeparatorProps {
  /** decision */
  readonly style?: string;
}

/** <synergos-share-bar> · pieza · diccionario: Share */
export interface ShareBarProps {
  /** decision */
  readonly platforms?: readonly string[];
  /** contenido */
  readonly shareLink?: string;
  /** contenido */
  readonly shareTitle?: string;
}

/** <synergos-stepper> · pieza · diccionario: Stepper */
export interface StepperProps {
  /** contenido */
  readonly steps?: readonly StepperItem[];
  /** decision */
  readonly currentStep?: number;
}

/** <synergos-storefront> · funcionalidad · diccionario: Storefront.Purchase, Storefront.Cart */
export interface StorefrontProps {
  /** contenido */
  readonly heading?: string;
  /** contenido */
  readonly subheading?: string;
  /** negocio */
  readonly apiBase: string;
  /** negocio */
  readonly lecturasBase: string;
  /** negocio */
  readonly purchasePath: string;
  /** negocio */
  readonly shippingCountry: string;
  /** negocio */
  readonly zonaHoraria: string;
  /** decision */
  readonly vista?: string;
  /** decision */
  readonly filtros: readonly FiltroFijo[];
  /** sitio */
  readonly rutas: readonly RutaDeUnaVista[];
  /** sitio */
  readonly cabecera?: string;
  /** decision */
  readonly headingLevel?: number;
  /** sesion */
  readonly sinSesion: boolean;
}

/** <synergos-tabs> · pieza */
export interface TabsProps {
  /** contenido */
  readonly tabs?: readonly TabsItem[];
  /** decision */
  readonly initialTab?: string;
}

/** <synergos-tag> · pieza · diccionario: Tag */
export interface TagProps {
  /** contenido */
  readonly label?: string;
  /** decision */
  readonly color?: string;
}

/** <synergos-timeline> · pieza · diccionario: Timeline */
export interface TimelineProps {
  /** contenido */
  readonly events?: readonly TimelineEntry[];
}

/** <synergos-timeline-horizontal> · pieza */
export interface TimelineHorizontalProps {
  /** contenido */
  readonly items?: readonly TimelineHorizontalItem[];
  /** decision */
  readonly snapEnabled: boolean;
}

/** <synergos-tour-guide> · pieza · diccionario: TourGuide, Common.Actions */
export interface TourGuideProps {
  /** contenido */
  readonly steps?: readonly TourGuideStep[];
  /** decision */
  readonly autoStart?: boolean;
}

/** <synergos-travel-shell> · funcionalidad · diccionario: Travel.Booking */
export interface TravelShellProps {
  /** contenido */
  readonly heading?: string;
  /** contenido */
  readonly subheading?: string;
  /** negocio */
  readonly apiBase: string;
  /** negocio */
  readonly bookingPath: string;
  /** sitio */
  readonly cabecera?: string;
}

/** <synergos-tree-view> · pieza · diccionario: TreeView */
export interface TreeViewProps {
  /** contenido */
  readonly tree?: readonly TreeViewNode[];
  /** decision */
  readonly expandAll?: boolean;
  /** contenido */
  readonly label?: string;
}

/** <synergos-video-player> · pieza · diccionario: Media, Video */
export interface VideoPlayerProps {
  /** contenido */
  readonly videoFile?: string;
  /** contenido */
  readonly posterImage?: string;
}

export const ACADEMY_SYNHOST: ElementoSynHost<AcademyProps> = {
  nombre: "academy",
  tipo: "funcionalidad",
  record: "AcademyProps",
  diccionario: ["Academy.Enrollment"],
  claves: ["Academy.Enrollment.Activating","Academy.Enrollment.Active","Academy.Enrollment.AlreadyEnrolled","Academy.Enrollment.BadRequest","Academy.Enrollment.ChangePlan","Academy.Enrollment.ConsoleEmpty","Academy.Enrollment.Enroll","Academy.Enrollment.Free","Academy.Enrollment.Generic","Academy.Enrollment.GoToClassroom","Academy.Enrollment.Heading","Academy.Enrollment.Loading","Academy.Enrollment.NotFound","Academy.Enrollment.Pay","Academy.Enrollment.PaymentFailed","Academy.Enrollment.Refund","Academy.Enrollment.RefundConfirm","Academy.Enrollment.RefundFailed","Academy.Enrollment.Refunded","Academy.Enrollment.SignInRequired","Academy.Enrollment.Total","Academy.Enrollment.Transient","Academy.Enrollment.Unavailable"],
  campos: ["heading","subheading","apiBase","enrollmentPath","cabecera"],
  listas: {},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "heading": "Aprende lo que el mercado pide",
    "subheading": "Catálogo, lecciones e instructores a tu ritmo",
    "apiBase": "/api/academy",
    "enrollmentPath": "directa",
    "cabecera": "secundaria"
  },
};

export const ACCORDION_SYNHOST: ElementoSynHost<AccordionProps> = {
  nombre: "accordion",
  tipo: "pieza",
  record: "AccordionProps",
  diccionario: [],
  claves: [],
  campos: ["items","allowMultiple"],
  listas: {"items":["title","body"]},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "items": [
      {
        "title": "¿Cuánto tarda el envío?",
        "body": "Entre 2 y 5 días hábiles en ciudades principales."
      },
      {
        "title": "¿Puedo devolver un producto?",
        "body": "Sí, dentro de los 30 días siguientes a la entrega."
      }
    ],
    "allowMultiple": true
  },
};

export const AGENDA_SYNHOST: ElementoSynHost<AgendaProps> = {
  nombre: "agenda",
  tipo: "funcionalidad",
  record: "AgendaProps",
  diccionario: ["Booking.Agenda"],
  claves: ["Booking.Agenda.Bookings","Booking.Agenda.CancelledBooking","Booking.Agenda.CancelledCount","Booking.Agenda.Customer","Booking.Agenda.Defaults.Heading","Booking.Agenda.Empty","Booking.Agenda.Error","Booking.Agenda.Live","Booking.Agenda.Loading","Booking.Agenda.NewBooking","Booking.Agenda.Next","Booking.Agenda.NoName","Booking.Agenda.Occupancy","Booking.Agenda.OnlyStaff","Booking.Agenda.Previous","Booking.Agenda.Reconnecting","Booking.Agenda.Service","Booking.Agenda.SignIn","Booking.Agenda.States.Cancelled","Booking.Agenda.States.Confirmed","Booking.Agenda.Status","Booking.Agenda.Time","Booking.Agenda.Today","Booking.Agenda.Unavailable"],
  campos: ["heading","subheading","servicios","camino","zona","acceso","headingLevel"],
  listas: {"servicios":["id","nombre","duracionMinutos","dias","abre","cierra","plazoCancelacionHoras"]},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "heading": "Agenda del día",
    "subheading": "Las reservas de hoy, al día",
    "servicios": [
      {
        "id": "51e3c7f8-96f8-4458-a650-5adec6126174",
        "nombre": "Masaje terapéutico · 60 min",
        "duracionMinutos": 60,
        "dias": [
          "Monday",
          "Wednesday",
          "Friday"
        ],
        "abre": "08:00",
        "cierra": "18:00",
        "plazoCancelacionHoras": 24
      }
    ],
    "camino": "no-disponible",
    "zona": "America/Bogota",
    "acceso": "sin-sesion",
    "headingLevel": 1
  },
};

export const ALQUILER_SYNHOST: ElementoSynHost<AlquilerProps> = {
  nombre: "alquiler",
  tipo: "funcionalidad",
  record: "AlquilerProps",
  diccionario: ["Alquiler"],
  claves: ["Alquiler.Catalog.DepositHeld","Alquiler.Catalog.EmptyMessage","Alquiler.Catalog.EmptyTitle","Alquiler.Catalog.Failed","Alquiler.Catalog.Loading","Alquiler.Catalog.Open","Alquiler.Catalog.PerDay","Alquiler.Catalog.Units","Alquiler.Defaults.Heading","Alquiler.Defaults.Subheading","Alquiler.Detail.Back","Alquiler.Detail.Includes","Alquiler.Detail.Loading","Alquiler.Detail.RateFrom","Alquiler.Detail.RatePerDay","Alquiler.Detail.Rates","Alquiler.Detail.Requires","Alquiler.Done.Line","Alquiler.Done.Title","Alquiler.Errors.AlreadyStarted","Alquiler.Errors.BadQuantity","Alquiler.Errors.BadWindow","Alquiler.Errors.Busy","Alquiler.Errors.CancelFailed","Alquiler.Errors.ConfirmFailed","Alquiler.Errors.DamageExceedsDeposit","Alquiler.Errors.DetailFailed","Alquiler.Errors.DetailGone","Alquiler.Errors.NoUnits","Alquiler.Errors.PriceUnavailable","Alquiler.Errors.QuoteFailed","Alquiler.Errors.ReserveFailed","Alquiler.Errors.RetentionExpired","Alquiler.Errors.ReturnFailed","Alquiler.Errors.SignInAction","Alquiler.Errors.SignInToRent","Alquiler.Errors.StaffRequired","Alquiler.Errors.WindowOutOfBounds","Alquiler.Errors.WindowTooLong","Alquiler.Form.Asked","Alquiler.Form.Bounds","Alquiler.Form.From","Alquiler.Form.Quote","Alquiler.Form.Quoting","Alquiler.Form.To","Alquiler.Form.Units","Alquiler.Mine.Cancel","Alquiler.Mine.CancelUntil","Alquiler.Mine.DepositUnknown","Alquiler.Mine.EmptyMessage","Alquiler.Mine.EmptyTitle","Alquiler.Mine.Failed","Alquiler.Mine.Line","Alquiler.Mine.Loading","Alquiler.Mine.Outcome","Alquiler.Mine.OutcomeUnknown","Alquiler.Mine.Returned","Alquiler.Mine.SealMismatch","Alquiler.Mine.SealUnverified","Alquiler.Mine.SealVerified","Alquiler.Mine.SignInMessage","Alquiler.Mine.SignInTitle","Alquiler.Mine.StateCancelled","Alquiler.Mine.StateConfirmed","Alquiler.Mine.StateDeclared","Alquiler.Mine.StateReturned","Alquiler.Nav.Equipment","Alquiler.Nav.Mine","Alquiler.Nav.Sections","Alquiler.Quote.Confirm","Alquiler.Quote.Confirming","Alquiler.Quote.Deposit","Alquiler.Quote.Expired","Alquiler.Quote.Held","Alquiler.Quote.HeldCancelled","Alquiler.Quote.Line","Alquiler.Quote.NotOffered","Alquiler.Quote.Reserve","Alquiler.Quote.Reserving","Alquiler.Quote.Undone","Alquiler.Seal.Mismatch","Alquiler.Seal.Pending","Alquiler.Seal.Unverified","Alquiler.Seal.Verified","Alquiler.Staff.BadAmount","Alquiler.Staff.Cancel","Alquiler.Staff.Confirm","Alquiler.Staff.Damage","Alquiler.Staff.EmptyTitle","Alquiler.Staff.Failed","Alquiler.Staff.Penalty","Alquiler.Staff.Title","Alquiler.Staff.Waiting"],
  campos: ["heading","subheading","category","apiBase","rentalPath","headingLevel"],
  listas: {},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "heading": "Alquiler de equipos",
    "subheading": "Por días, con la garantía retenida y no cobrada",
    "category": "andamios",
    "apiBase": "/api/alquiler",
    "rentalPath": "directa",
    "headingLevel": 1
  },
};

export const APP_LAUNCHER_SYNHOST: ElementoSynHost<AppLauncherProps> = {
  nombre: "app-launcher",
  tipo: "funcionalidad",
  record: "AppLauncherProps",
  diccionario: ["AppLauncher","Common.States"],
  claves: ["AppLauncher.Capabilities","AppLauncher.Count.Filtered","AppLauncher.Count.One","AppLauncher.Count.Other","AppLauncher.EmbedPreview","AppLauncher.Empty","AppLauncher.Filters.All","AppLauncher.Filters.Aria","AppLauncher.Filters.Capability","AppLauncher.Filters.Industry","AppLauncher.Filters.Persona","AppLauncher.Open","AppLauncher.Search.Label","AppLauncher.Search.Placeholder","AppLauncher.Status.Aria","AppLauncher.Status.Beta","AppLauncher.Status.Live","AppLauncher.Title","Common.States.ComingSoon","Common.States.Error","Common.States.Loading","Common.States.New","Common.States.NoResults","Common.States.NotAvailable","Common.States.Optional","Common.States.Required","Common.States.Success"],
  campos: ["title","subtitle","apps"],
  listas: {"apps":["name","id","tagline","icon","status","industry","persona","capabilities","url","demoMode"]},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "title": "Explora las apps",
    "subtitle": "Un motor, muchos productos",
    "apps": [
      {
        "name": "Tienda",
        "id": "tienda",
        "tagline": "Catálogo, carrito y checkout.",
        "icon": "bag",
        "status": "live",
        "industry": "Retail",
        "persona": "Comprador",
        "capabilities": [
          "Catálogo",
          "Pagos"
        ],
        "url": "/tienda",
        "demoMode": "deeplink"
      },
      {
        "name": "Gobierno",
        "id": "gobierno",
        "status": "soon",
        "industry": "Sector público",
        "persona": "Ciudadano",
        "capabilities": [
          "Trámites",
          "Citas"
        ],
        "url": "/gobierno",
        "demoMode": "embed"
      }
    ]
  },
};

export const AUDIO_PLAYER_SYNHOST: ElementoSynHost<AudioPlayerProps> = {
  nombre: "audio-player",
  tipo: "pieza",
  record: "AudioPlayerProps",
  diccionario: ["Media","Audio"],
  claves: ["Audio.Aria","Audio.Empty","Media.Mute","Media.Pause","Media.Play","Media.Seek","Media.Time","Media.Unmute","Media.Volume"],
  campos: ["audioFile","trackTitle","artistName"],
  listas: {},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "audioFile": "/media/podcast/episodio-12.mp3",
    "trackTitle": "Episodio 12: la ciudad que camina",
    "artistName": "Radio Synergos"
  },
};

export const AVATAR_SYNHOST: ElementoSynHost<AvatarProps> = {
  nombre: "avatar",
  tipo: "pieza",
  record: "AvatarProps",
  diccionario: ["Avatar"],
  claves: ["Avatar.Fallback","Avatar.Status.Away","Avatar.Status.Busy","Avatar.Status.Offline","Avatar.Status.Online"],
  campos: ["src","alt"],
  listas: {},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "src": "/media/equipo/ana-gomez.jpg?width=256&format=webp&quality=80",
    "alt": "Ana Gómez, directora de producto"
  },
};

export const AVATAR_GROUP_SYNHOST: ElementoSynHost<AvatarGroupProps> = {
  nombre: "avatar-group",
  tipo: "pieza",
  record: "AvatarGroupProps",
  diccionario: ["AvatarGroup","Avatar"],
  claves: ["Avatar.Fallback","Avatar.Status.Away","Avatar.Status.Busy","Avatar.Status.Offline","Avatar.Status.Online","AvatarGroup.Count.One","AvatarGroup.Count.Other","AvatarGroup.Empty","AvatarGroup.Label","AvatarGroup.More","AvatarGroup.Rest"],
  campos: ["avatars","maxVisible","label"],
  listas: {"avatars":["name","src"]},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "avatars": [
      {
        "name": "Ana Gómez",
        "src": "/media/equipo/ana-gomez.jpg"
      },
      {
        "name": "Luis Pardo",
        "src": "/media/equipo/luis-pardo.jpg"
      },
      {
        "name": "Marta Ruiz"
      }
    ],
    "maxVisible": 2,
    "label": "Equipo directivo"
  },
};

export const BADGE_GROUP_SYNHOST: ElementoSynHost<BadgeGroupProps> = {
  nombre: "badge-group",
  tipo: "pieza",
  record: "BadgeGroupProps",
  diccionario: ["BadgeGroup"],
  claves: ["BadgeGroup.Aria","BadgeGroup.Empty"],
  campos: ["badges","layout"],
  listas: {"badges":["label","tone","icon"]},
  selectores: [
    {
      "propiedad": "layout",
      "dataType": "DTSelectDisplayLayout",
      "multiple": false,
      "campo": "layout",
      "valores": [
        {
          "editor": "inline",
          "viaja": "inline"
        },
        {
          "editor": "stack",
          "viaja": "stack"
        },
        {
          "editor": "grid",
          "viaja": "grid"
        },
        {
          "editor": "cluster",
          "viaja": "wrap"
        }
      ]
    }
  ],
  ejemplo: {
    "culture": "es-CO",
    "badges": [
      {
        "label": "Envío gratis",
        "tone": "success",
        "icon": "truck"
      },
      {
        "label": "Nuevo",
        "tone": "brand"
      }
    ],
    "layout": "stack"
  },
};

export const BLOGS_SYNHOST: ElementoSynHost<BlogsProps> = {
  nombre: "blogs",
  tipo: "funcionalidad",
  record: "BlogsProps",
  diccionario: ["Blogs.Comentarios","Blogs.Moderacion","Blogs.Red"],
  claves: ["Blogs.Comentarios.EnRevision","Blogs.Comentarios.MeGustaNoGuardado","Blogs.Comentarios.MeGustaSinSesion","Blogs.Comentarios.NoPublicado","Blogs.Comentarios.SinSesion","Blogs.Moderacion.Ayuda","Blogs.Moderacion.Cancelar","Blogs.Moderacion.Cerrar","Blogs.Moderacion.Cola","Blogs.Moderacion.ColaNoCargo","Blogs.Moderacion.ColaVacia","Blogs.Moderacion.Comentario","Blogs.Moderacion.Confirmar","Blogs.Moderacion.Contenido","Blogs.Moderacion.Decidida","Blogs.Moderacion.Denunciar","Blogs.Moderacion.Denuncias","Blogs.Moderacion.Enviada","Blogs.Moderacion.Enviar","Blogs.Moderacion.Fecha","Blogs.Moderacion.Mantener","Blogs.Moderacion.Mensaje","Blogs.Moderacion.Motivo","Blogs.Moderacion.NoDecidida","Blogs.Moderacion.NoEnviada","Blogs.Moderacion.PorQue","Blogs.Moderacion.Publicacion","Blogs.Moderacion.Que","Blogs.Moderacion.Retirar","Blogs.Moderacion.SesionParaModerar","Blogs.Moderacion.SinPermiso","Blogs.Moderacion.SinSesion","Blogs.Moderacion.Titulo","Blogs.Moderacion.YaNoEsta","Blogs.Red.EscribirSinSesion","Blogs.Red.EscribirSinSesionTexto","Blogs.Red.PerfilSinSesion","Blogs.Red.PerfilSinSesionTexto","Blogs.Red.PublicacionDe","Blogs.Red.PublicacionNoDisponible","Blogs.Red.PublicacionNoDisponibleTexto","Blogs.Red.Publicaciones","Blogs.Red.SesionParaPublicar","Blogs.Red.UnaPublicacion"],
  campos: ["heading","subheading","apiBase","lecturasBase","moderacionBase","vista","filtros","rutas"],
  listas: {"filtros":["campo","valor"],"rutas":["vista","url"]},
  selectores: [
    {
      "propiedad": "vista",
      "dataType": "DTSelectVistaDeBlogs",
      "multiple": false,
      "campo": "vista",
      "valores": [
        {
          "editor": "inicio",
          "viaja": "inicio"
        },
        {
          "editor": "explorar",
          "viaja": "explorar"
        },
        {
          "editor": "publicacion",
          "viaja": "publicacion"
        },
        {
          "editor": "perfil",
          "viaja": "perfil"
        },
        {
          "editor": "notificaciones",
          "viaja": "notificaciones"
        },
        {
          "editor": "mensajes",
          "viaja": "mensajes"
        },
        {
          "editor": "guardados",
          "viaja": "guardados"
        },
        {
          "editor": "escribir",
          "viaja": "escribir"
        },
        {
          "editor": "estudio",
          "viaja": "estudio"
        },
        {
          "editor": "moderacion",
          "viaja": "moderacion"
        }
      ]
    }
  ],
  ejemplo: {
    "culture": "es-CO",
    "heading": "Conecta, publica y crece tu audiencia",
    "subheading": "Sigue autores, publica historias y reacciona en tiempo real",
    "apiBase": "/api/blogs",
    "lecturasBase": "/api/lecturas/blogs",
    "moderacionBase": "/api/moderacion",
    "vista": "explorar",
    "filtros": [
      {
        "campo": "etiqueta",
        "valor": "arquitectura"
      }
    ],
    "rutas": [
      {
        "vista": "inicio",
        "url": "/tienda/"
      },
      {
        "vista": "carrito",
        "url": "/tienda/carrito/"
      }
    ]
  },
};

export const BOOKING_WIZARD_SYNHOST: ElementoSynHost<BookingWizardProps> = {
  nombre: "booking-wizard",
  tipo: "funcionalidad",
  record: "BookingWizardProps",
  diccionario: ["Travel.Booking"],
  claves: ["Travel.Booking.BadRequest","Travel.Booking.CancelPending","Travel.Booking.CancelledNoCharge","Travel.Booking.Generic","Travel.Booking.HoldExpired","Travel.Booking.ItemNotFulfilled","Travel.Booking.ItemTaken","Travel.Booking.MyBookingCancel","Travel.Booking.MyBookingCancelDone","Travel.Booking.MyBookingCancelFailed","Travel.Booking.MyBookingCancelledStatus","Travel.Booking.MyBookingConfirmCancel","Travel.Booking.MyBookingConfirmed","Travel.Booking.MyBookingHeading","Travel.Booking.MyBookingKeep","Travel.Booking.MyBookingNotFound","Travel.Booking.MyBookingReference","Travel.Booking.MyBookingRefundSummary","Travel.Booking.MyBookingStatus","Travel.Booking.MyBookingStay","Travel.Booking.MyBookingUnavailable","Travel.Booking.NoDates","Travel.Booking.NotBookable","Travel.Booking.NotConfirmable","Travel.Booking.NotFound","Travel.Booking.NothingFulfilled","Travel.Booking.PartRefunded","Travel.Booking.PartiallyConfirmed","Travel.Booking.PastTripsUnavailable","Travel.Booking.PaymentFailed","Travel.Booking.PriceUnavailable","Travel.Booking.ReadOnlyTrip","Travel.Booking.RefundIssued","Travel.Booking.RoomBadRequest","Travel.Booking.RoomNotBookable","Travel.Booking.RoomTaken","Travel.Booking.SignIn","Travel.Booking.SignInRequired","Travel.Booking.StaySignIn","Travel.Booking.StillPending","Travel.Booking.Unavailable"],
  campos: ["destinationLabel","apiBase","bookingPath","stay"],
  listas: {},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "destinationLabel": "Torre Bocagrande Beach Resort",
    "apiBase": "/api/booking",
    "bookingPath": "directa",
    "stay": "ctg-bocagrande"
  },
};

export const BREADCRUMB_SYNHOST: ElementoSynHost<BreadcrumbProps> = {
  nombre: "breadcrumb",
  tipo: "pieza",
  record: "BreadcrumbProps",
  diccionario: ["Nav.Breadcrumb"],
  claves: ["Nav.Breadcrumb"],
  campos: ["items"],
  listas: {"items":["label","href"]},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "items": [
      {
        "label": "Inicio",
        "href": "/"
      },
      {
        "label": "Tienda",
        "href": "/tienda"
      },
      {
        "label": "Zapatos"
      }
    ]
  },
};

export const CAROUSEL_SYNHOST: ElementoSynHost<CarouselProps> = {
  nombre: "carousel",
  tipo: "pieza",
  record: "CarouselProps",
  diccionario: ["Slider"],
  claves: ["Slider.Aria","Slider.Current","Slider.GoToSlide","Slider.Next","Slider.Pager","Slider.Pause","Slider.Play","Slider.Previous","Slider.SlideOf"],
  campos: ["slides","autoplay","interval"],
  listas: {"slides":["src","alt","label","linkUrl"]},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "slides": [
      {
        "src": "/media/sala.jpg?width=1600&format=webp&quality=80",
        "alt": "Sala con ventanal",
        "label": "La sala",
        "linkUrl": "/propiedades/101"
      },
      {
        "src": "/media/cocina.jpg?width=1600&format=webp&quality=80",
        "alt": "Cocina integral",
        "label": "La cocina"
      }
    ],
    "autoplay": true,
    "interval": 4000
  },
};

export const CHART_BAR_SYNHOST: ElementoSynHost<ChartBarProps> = {
  nombre: "chart-bar",
  tipo: "pieza",
  record: "ChartBarProps",
  diccionario: ["ChartBar"],
  claves: ["ChartBar.Aria","ChartBar.Category","ChartBar.Empty","ChartBar.Summary.One","ChartBar.Summary.Other","ChartBar.Value"],
  campos: ["title","orientation","data"],
  listas: {"data":["label","value"]},
  selectores: [
    {
      "propiedad": "orientation",
      "dataType": "DTSelectOrientation",
      "multiple": false,
      "campo": "orientation",
      "valores": [
        {
          "editor": "horizontal",
          "viaja": "horizontal"
        },
        {
          "editor": "vertical",
          "viaja": "vertical"
        }
      ]
    }
  ],
  ejemplo: {
    "culture": "es-CO",
    "title": "Afiliados nuevos por trimestre",
    "orientation": "horizontal",
    "data": [
      {
        "label": "T1",
        "value": 1200
      },
      {
        "label": "T2",
        "value": 1845300
      },
      {
        "label": "T3",
        "value": 950.5
      }
    ]
  },
};

export const COLOR_PICKER_SYNHOST: ElementoSynHost<ColorPickerProps> = {
  nombre: "color-picker",
  tipo: "pieza",
  record: "ColorPickerProps",
  diccionario: ["ColorPicker"],
  claves: ["ColorPicker.Hex","ColorPicker.Invalid","ColorPicker.Label"],
  campos: ["label","initialColor","palette"],
  listas: {},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "label": "Color de acento de tu tienda",
    "initialColor": "#0f766e",
    "palette": [
      "#0f766e",
      "#b45309",
      "#7c3aed",
      "#be123c"
    ]
  },
};

export const COLOR_SWATCHES_SYNHOST: ElementoSynHost<ColorSwatchesProps> = {
  nombre: "color-swatches",
  tipo: "pieza",
  record: "ColorSwatchesProps",
  diccionario: ["ColorSwatches"],
  claves: ["ColorSwatches.Aria","ColorSwatches.Empty","ColorSwatches.None","ColorSwatches.Selected"],
  campos: ["swatches","shape"],
  listas: {"swatches":["color","label"]},
  selectores: [
    {
      "propiedad": "shape",
      "dataType": "DTSelectSwatchShape",
      "multiple": false,
      "campo": "shape",
      "valores": [
        {
          "editor": "swatch",
          "viaja": "square"
        },
        {
          "editor": "chip",
          "viaja": "pill"
        },
        {
          "editor": "dot",
          "viaja": "circle"
        },
        {
          "editor": "circle",
          "viaja": "circle"
        }
      ]
    }
  ],
  ejemplo: {
    "culture": "es-CO",
    "swatches": [
      {
        "color": "#1e3a8a",
        "label": "Azul noche"
      },
      {
        "color": "#f97316",
        "label": "Naranja"
      }
    ],
    "shape": "circle"
  },
};

export const COOKIE_CONSENT_SYNHOST: ElementoSynHost<CookieConsentProps> = {
  nombre: "cookie-consent",
  tipo: "pieza",
  record: "CookieConsentProps",
  diccionario: ["Cookie"],
  claves: ["Cookie.AcceptAll","Cookie.AlwaysOn","Cookie.Analytics.Description","Cookie.Analytics.Label","Cookie.BannerMessage","Cookie.Customize","Cookie.Marketing.Description","Cookie.Marketing.Label","Cookie.MoreInfo","Cookie.Necessary.Description","Cookie.Necessary.Label","Cookie.Options","Cookie.RejectAll","Cookie.SavePreferences","Cookie.Title"],
  campos: ["bannerText","acceptLabel","rejectLabel","settingsLabel","policyLink","policyLabel"],
  listas: {},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "bannerText": "Usamos cookies propias y de terceros para medir el uso del sitio.",
    "acceptLabel": "Acepto todas",
    "rejectLabel": "Sólo las necesarias",
    "settingsLabel": "Elegir cuáles",
    "policyLink": "/privacidad",
    "policyLabel": "Política de privacidad"
  },
};

export const COUNTDOWN_CLOCK_SYNHOST: ElementoSynHost<CountdownClockProps> = {
  nombre: "countdown-clock",
  tipo: "pieza",
  record: "CountdownClockProps",
  diccionario: ["Countdown"],
  claves: ["Countdown.Days","Countdown.Hours","Countdown.Milestone.Day","Countdown.Milestone.Hour","Countdown.Milestone.Minute","Countdown.Milestone.TenMinutes","Countdown.Minutes","Countdown.Seconds","Countdown.Short.Minutes","Countdown.Short.Seconds","Countdown.Started","Countdown.Unavailable"],
  campos: ["targetDate"],
  listas: {},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "targetDate": "2030-12-31T23:59:59-05:00"
  },
};

export const COUNTDOWN_DIGITAL_SYNHOST: ElementoSynHost<CountdownDigitalProps> = {
  nombre: "countdown-digital",
  tipo: "pieza",
  record: "CountdownDigitalProps",
  diccionario: ["Countdown"],
  claves: ["Countdown.Days","Countdown.Hours","Countdown.Milestone.Day","Countdown.Milestone.Hour","Countdown.Milestone.Minute","Countdown.Milestone.TenMinutes","Countdown.Minutes","Countdown.Seconds","Countdown.Short.Minutes","Countdown.Short.Seconds","Countdown.Started","Countdown.Unavailable"],
  campos: ["targetDate","showLabels","style"],
  listas: {},
  selectores: [
    {
      "propiedad": "style",
      "dataType": "DTSelectCountdownStyle",
      "multiple": false,
      "campo": "style",
      "valores": [
        {
          "editor": "digits",
          "viaja": "plain"
        },
        {
          "editor": "flip",
          "viaja": "flip"
        }
      ]
    }
  ],
  ejemplo: {
    "culture": "es-CO",
    "targetDate": "2030-12-31T23:59:59-05:00",
    "showLabels": false,
    "style": "plain"
  },
};

export const DATA_GRID_SYNHOST: ElementoSynHost<DataGridProps> = {
  nombre: "data-grid",
  tipo: "pieza",
  record: "DataGridProps",
  diccionario: ["DataGrid"],
  claves: ["DataGrid.Aria","DataGrid.Count.One","DataGrid.Count.Other","DataGrid.Cta","DataGrid.Date","DataGrid.Detail","DataGrid.Duration","DataGrid.Empty","DataGrid.Free","DataGrid.Level","DataGrid.Loading","DataGrid.Location","DataGrid.NoResults","DataGrid.PerMonth","DataGrid.Place","DataGrid.Price","DataGrid.PriceFrom"],
  campos: ["rows"],
  listas: {"rows":["id","title","href","image","imageAlt","badge","specs"]},
  selectores: [
    {
      "propiedad": "fuente",
      "dataType": "DTSelectFuenteDeListado",
      "multiple": false,
      "campo": null,
      "valores": [
        {
          "editor": "fichas",
          "viaja": null
        },
        {
          "editor": "cursos",
          "viaja": null
        },
        {
          "editor": "eventos",
          "viaja": null
        },
        {
          "editor": "inmuebles",
          "viaja": null
        }
      ],
      "deDatos": true
    }
  ],
  ejemplo: {
    "culture": "es-CO",
    "rows": [
      {
        "id": "ficha-1",
        "title": "Asesoría express",
        "href": "/booking/servicios/asesoria-express/",
        "image": "/media/asesoria.jpg",
        "imageAlt": "Asesoría express",
        "badge": "Consultoría",
        "specs": [
          {
            "label": "Precio",
            "value": "$ 180.000"
          }
        ]
      }
    ]
  },
};

export const DROPDOWN_SYNHOST: ElementoSynHost<DropdownProps> = {
  nombre: "dropdown",
  tipo: "pieza",
  record: "DropdownProps",
  diccionario: ["Dropdown","Common.States"],
  claves: ["Common.States.ComingSoon","Common.States.Error","Common.States.Loading","Common.States.New","Common.States.NoResults","Common.States.NotAvailable","Common.States.Optional","Common.States.Required","Common.States.Success","Dropdown.Filter","Dropdown.Search","Dropdown.Trigger"],
  campos: ["triggerLabel","options","selectedValue","searchable"],
  listas: {"options":["value","label","href"]},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "triggerLabel": "País",
    "options": [
      {
        "value": "co",
        "label": "Colombia"
      },
      {
        "value": "mx",
        "label": "México",
        "href": "/mx"
      }
    ],
    "selectedValue": "co",
    "searchable": true
  },
};

export const EHR_SYNHOST: ElementoSynHost<EhrProps> = {
  nombre: "ehr",
  tipo: "funcionalidad",
  record: "EhrProps",
  diccionario: ["Health.Appointment","Health.Consent","Health.Record"],
  claves: ["Health.Appointment.AlreadyCancelled","Health.Appointment.AlreadyStarted","Health.Appointment.BadRequest","Health.Appointment.BadWindow","Health.Appointment.Cancel","Health.Appointment.CancelFailed","Health.Appointment.CancelNoCopay","Health.Appointment.CancelledNoCharge","Health.Appointment.CancelledNoRefund","Health.Appointment.CancelledRefund","Health.Appointment.ConfirmCancel","Health.Appointment.ConfirmCancelNo","Health.Appointment.ConfirmCancelYes","Health.Appointment.ConsentMissing","Health.Appointment.Copay","Health.Appointment.CopayUnavailable","Health.Appointment.Generic","Health.Appointment.Heading","Health.Appointment.Loading","Health.Appointment.NoAgenda","Health.Appointment.NoCopay","Health.Appointment.NoRefund","Health.Appointment.NoSlots","Health.Appointment.NotCancellable","Health.Appointment.NotConfirmable","Health.Appointment.NotFound","Health.Appointment.PaymentFailed","Health.Appointment.RefundAll","Health.Appointment.RefundIssued","Health.Appointment.RefundNone","Health.Appointment.RefundPart","Health.Appointment.RefundPolicy","Health.Appointment.Refunded","Health.Appointment.SignInRequired","Health.Appointment.SlotExpired","Health.Appointment.SlotTaken","Health.Appointment.StateCancelled","Health.Appointment.StateConfirmed","Health.Appointment.StatePending","Health.Appointment.StateReview","Health.Appointment.StateUndone","Health.Appointment.Unavailable","Health.Consent.Accept","Health.Consent.Granted","Health.Consent.Purpose","Health.Consent.Responsible","Health.Consent.Retention","Health.Consent.Revoke","Health.Consent.Revoked","Health.Consent.Title","Health.Consent.Use","Health.Record.AccountIntro","Health.Record.AccountTitle","Health.Record.AccountUnreadable","Health.Record.Active","Health.Record.Address","Health.Record.AgendaDenied","Health.Record.AgendaTitle","Health.Record.AgendaUnreadable","Health.Record.Allergies","Health.Record.Answered","Health.Record.Appointment","Health.Record.Approve","Health.Record.ArrivalFailed","Health.Record.ArrivalNotNext","Health.Record.Assessment","Health.Record.Back","Health.Record.BirthDate","Health.Record.BirthDateHint","Health.Record.CardUnreadable","Health.Record.Charged","Health.Record.CheckIn","Health.Record.CheckInFailed","Health.Record.CheckInInvalid","Health.Record.CheckInSaved","Health.Record.Close","Health.Record.Conditions","Health.Record.ConsentMissing","Health.Record.Date","Health.Record.Day","Health.Record.DayHint","Health.Record.Days","Health.Record.DeclaredNote","Health.Record.DeniedText","Health.Record.DeniedTitle","Health.Record.Document","Health.Record.Dose","Health.Record.DownloadRecipe","Health.Record.DownloadReport","Health.Record.Draft","Health.Record.Edit","Health.Record.EmergencyContact","Health.Record.EmptyText","Health.Record.EmptyTitle","Health.Record.Exams","Health.Record.Expired","Health.Record.Flag","Health.Record.FlagCritical","Health.Record.FlagHigh","Health.Record.FlagLow","Health.Record.FlagNormal","Health.Record.Frequency","Health.Record.FullName","Health.Record.HomeIntro","Health.Record.HomeTitle","Health.Record.InboxDenied","Health.Record.InboxEmpty","Health.Record.InboxTitle","Health.Record.InboxUnreadable","Health.Record.InboxWithoutConsent","Health.Record.Indication","Health.Record.Instructions","Health.Record.Insurer","Health.Record.IssueRecipe","Health.Record.KindMessage","Health.Record.KindRenewal","Health.Record.KindResult","Health.Record.LoadResult","Health.Record.Loading","Health.Record.Medication","Health.Record.Medications","Health.Record.MemberNumber","Health.Record.MessageInvalid","Health.Record.MessageSent","Health.Record.MessageText","Health.Record.MessageTo","Health.Record.MessagesTitle","Health.Record.MessagesUnreadable","Health.Record.MyMedicationTitle","Health.Record.MyResultsTitle","Health.Record.Net","Health.Record.NewMessage","Health.Record.NewNote","Health.Record.NewOrder","Health.Record.NewRecipe","Health.Record.NextAppointment","Health.Record.NoAppointments","Health.Record.NoCharges","Health.Record.NoMedication","Health.Record.NoMember","Health.Record.NoMessages","Health.Record.NoNextAppointment","Health.Record.NoNotes","Health.Record.NoOrders","Health.Record.NoRecipes","Health.Record.NoRecordText","Health.Record.NoRecordTitle","Health.Record.NoRecordYet","Health.Record.NoResult","Health.Record.NoResultsReady","Health.Record.NoResultsYet","Health.Record.NoneRecorded","Health.Record.NotPreRegistered","Health.Record.NoteAlreadySigned","Health.Record.NoteFailed","Health.Record.NoteInvalid","Health.Record.NoteNoKey","Health.Record.NoteSaved","Health.Record.NoteSigned","Health.Record.Notes","Health.Record.NotesFor","Health.Record.NotesTitle","Health.Record.NotesUnreadable","Health.Record.Objective","Health.Record.OnePerLine","Health.Record.OpenDone","Health.Record.OpenFailed","Health.Record.OpenIntro","Health.Record.OpenInvalid","Health.Record.OpenNoRole","Health.Record.OpenPatient","Health.Record.OpenRecord","Health.Record.OrderDone","Health.Record.OrderInvalid","Health.Record.OrderOpen","Health.Record.OrderSaved","Health.Record.OrderType","Health.Record.OrdersTitle","Health.Record.OrdersUnreadable","Health.Record.Paid","Health.Record.PastRecipes","Health.Record.PatientEmail","Health.Record.PatientRecord","Health.Record.Pending","Health.Record.Phone","Health.Record.PlaceOrder","Health.Record.PlanLabel","Health.Record.PreRegistered","Health.Record.Professional","Health.Record.Range","Health.Record.Reason","Health.Record.RecipeInvalid","Health.Record.RecipeIssued","Health.Record.RecipeRevokedNotice","Health.Record.RecipesTitle","Health.Record.RecipesUnreadable","Health.Record.Refresh","Health.Record.Refunded","Health.Record.Reject","Health.Record.RejectReason","Health.Record.Release","Health.Record.Released","Health.Record.RenewalApproved","Health.Record.RenewalNotPossible","Health.Record.RenewalRejected","Health.Record.RenewalRequested","Health.Record.RenewalStateApproved","Health.Record.RenewalStateRejected","Health.Record.RenewalStateRequested","Health.Record.RenewalsTitle","Health.Record.RepliesReady","Health.Record.Reply","Health.Record.ReplySent","Health.Record.ReplyText","Health.Record.Report","Health.Record.RequestRenewal","Health.Record.ResultInvalid","Health.Record.ResultLoaded","Health.Record.ResultNote","Health.Record.ResultReleased","Health.Record.ResultsReady","Health.Record.ResultsUnreadable","Health.Record.Retry","Health.Record.Revoke","Health.Record.RevokedLabel","Health.Record.SaveDraft","Health.Record.SaveFailed","Health.Record.ScheduleAppointment","Health.Record.Search","Health.Record.SearchFailed","Health.Record.SeeAccount","Health.Record.SeeAppointments","Health.Record.SeeMessages","Health.Record.SeeResults","Health.Record.Send","Health.Record.SendMessage","Health.Record.Sign","Health.Record.SignInText","Health.Record.SignInTitle","Health.Record.SignatureInvalid","Health.Record.SignatureValid","Health.Record.Signed","Health.Record.StartCheckIn","Health.Record.StateArrived","Health.Record.StateBooked","Health.Record.StateInRoom","Health.Record.StateNoShow","Health.Record.StateSeen","Health.Record.StepArrive","Health.Record.StepAttend","Health.Record.StepRoom","Health.Record.Subjective","Health.Record.SummaryEmpty","Health.Record.SummaryUnreadable","Health.Record.Title","Health.Record.Total","Health.Record.TypeImaging","Health.Record.TypeLab","Health.Record.TypeReferral","Health.Record.Unit","Health.Record.UnreadableText","Health.Record.UnreadableTitle","Health.Record.Unreleased","Health.Record.UpdateCheckIn","Health.Record.Vaccines","Health.Record.ValidUntil","Health.Record.Validate","Health.Record.ValidateFailed","Health.Record.ValidateNoConsent","Health.Record.Validated","Health.Record.Value","Health.Record.Verify","Health.Record.ViewAgenda","Health.Record.ViewSummary","Health.Record.WaitingReplies","Health.Record.WaitingReply","Health.Record.You","Health.Record.YourDetails","Health.Record.YourHealth"],
  campos: ["apiBase","lecturasBase","appointmentPath","zona","historiaBase","devolucionTotalHoras","devolucionParcialHoras","devolucionParcialPorcentaje","sinSesion","headingLevel"],
  listas: {},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "apiBase": "/api/ehr",
    "lecturasBase": "/api/lecturas/salud",
    "appointmentPath": "directa",
    "zona": "America/Bogota",
    "historiaBase": "/api/healthcare",
    "devolucionTotalHoras": 24,
    "devolucionParcialHoras": 2,
    "devolucionParcialPorcentaje": 50,
    "sinSesion": false,
    "headingLevel": 1
  },
};

export const EVENTOS_SYNHOST: ElementoSynHost<EventosProps> = {
  nombre: "eventos",
  tipo: "funcionalidad",
  record: "EventosProps",
  diccionario: ["Events.Sale","Events.Purchase"],
  claves: ["Events.Purchase.AttendeesInvalid","Events.Purchase.BackToEvents","Events.Purchase.ConfirmPending","Events.Purchase.Failed","Events.Purchase.FreeConfirmPending","Events.Purchase.FreeContinue","Events.Purchase.FreeFailed","Events.Purchase.FreeReceived","Events.Purchase.HoldExpired","Events.Purchase.InProgress","Events.Purchase.LinkSignIn","Events.Purchase.NotCompleted","Events.Purchase.NotFound","Events.Purchase.NotOnSale","Events.Purchase.OverLimit","Events.Purchase.PaymentDeclined","Events.Purchase.PendingCancel","Events.Purchase.PendingChooseOther","Events.Purchase.PendingCompleted","Events.Purchase.PendingFound","Events.Purchase.PendingOpen","Events.Purchase.PendingOpenElsewhere","Events.Purchase.PendingResume","Events.Purchase.PendingUnanswered","Events.Purchase.PendingUnknown","Events.Purchase.PendingUnknownElsewhere","Events.Purchase.PromoDiscount","Events.Purchase.PromoExpired","Events.Purchase.PromoFailed","Events.Purchase.PromoLocked","Events.Purchase.PromoNotApplicable","Events.Purchase.PromoRemoved","Events.Purchase.PromoTooMany","Events.Purchase.PromoUnknown","Events.Purchase.RefundInProgress","Events.Purchase.Retry","Events.Purchase.SessionRequired","Events.Purchase.SignIn","Events.Purchase.SignInText","Events.Purchase.SignInTitle","Events.Purchase.SoldOut","Events.Purchase.Unavailable","Events.Sale.Closed","Events.Sale.NotYet"],
  campos: ["heading","subheading","role","apiBase","feePercent","platformFeePercent","purchasePath","cabecera"],
  listas: {},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "heading": "Vive los mejores eventos",
    "subheading": "Conciertos, teatro y festivales",
    "role": "organizer",
    "apiBase": "/api/eventos",
    "feePercent": 12,
    "platformFeePercent": 10,
    "purchasePath": "directa",
    "cabecera": "secundaria"
  },
};

export const FAB_SYNHOST: ElementoSynHost<FabProps> = {
  nombre: "fab",
  tipo: "pieza",
  record: "FabProps",
  diccionario: ["Fab"],
  claves: ["Fab.Aria"],
  campos: ["iconKey","actionLink","target","position","label"],
  listas: {},
  selectores: [
    {
      "propiedad": "iconKey",
      "dataType": "DTSelectIcono",
      "multiple": false,
      "campo": "iconKey",
      "valores": [
        {
          "editor": "alert-circle",
          "viaja": "alert-circle"
        },
        {
          "editor": "alert-triangle",
          "viaja": "alert-triangle"
        },
        {
          "editor": "arrow-down",
          "viaja": "arrow-down"
        },
        {
          "editor": "arrow-left",
          "viaja": "arrow-left"
        },
        {
          "editor": "arrow-right",
          "viaja": "arrow-right"
        },
        {
          "editor": "arrow-up",
          "viaja": "arrow-up"
        },
        {
          "editor": "award",
          "viaja": "award"
        },
        {
          "editor": "bell",
          "viaja": "bell"
        },
        {
          "editor": "calendar",
          "viaja": "calendar"
        },
        {
          "editor": "check",
          "viaja": "check"
        },
        {
          "editor": "check-circle",
          "viaja": "check-circle"
        },
        {
          "editor": "chevron-down",
          "viaja": "chevron-down"
        },
        {
          "editor": "chevron-left",
          "viaja": "chevron-left"
        },
        {
          "editor": "chevron-right",
          "viaja": "chevron-right"
        },
        {
          "editor": "chevron-up",
          "viaja": "chevron-up"
        },
        {
          "editor": "clock",
          "viaja": "clock"
        },
        {
          "editor": "credit-card",
          "viaja": "credit-card"
        },
        {
          "editor": "download",
          "viaja": "download"
        },
        {
          "editor": "edit",
          "viaja": "edit"
        },
        {
          "editor": "external-link",
          "viaja": "external-link"
        },
        {
          "editor": "eye",
          "viaja": "eye"
        },
        {
          "editor": "file-text",
          "viaja": "file-text"
        },
        {
          "editor": "gift",
          "viaja": "gift"
        },
        {
          "editor": "globe",
          "viaja": "globe"
        },
        {
          "editor": "heart",
          "viaja": "heart"
        },
        {
          "editor": "help-circle",
          "viaja": "help-circle"
        },
        {
          "editor": "home",
          "viaja": "home"
        },
        {
          "editor": "image",
          "viaja": "image"
        },
        {
          "editor": "info",
          "viaja": "info"
        },
        {
          "editor": "lock",
          "viaja": "lock"
        },
        {
          "editor": "mail",
          "viaja": "mail"
        },
        {
          "editor": "map-pin",
          "viaja": "map-pin"
        },
        {
          "editor": "menu",
          "viaja": "menu"
        },
        {
          "editor": "message",
          "viaja": "message"
        },
        {
          "editor": "minus",
          "viaja": "minus"
        },
        {
          "editor": "phone",
          "viaja": "phone"
        },
        {
          "editor": "play",
          "viaja": "play"
        },
        {
          "editor": "plus",
          "viaja": "plus"
        },
        {
          "editor": "search",
          "viaja": "search"
        },
        {
          "editor": "settings",
          "viaja": "settings"
        },
        {
          "editor": "shield-check",
          "viaja": "shield-check"
        },
        {
          "editor": "shopping-cart",
          "viaja": "shopping-cart"
        },
        {
          "editor": "star",
          "viaja": "star"
        },
        {
          "editor": "tag",
          "viaja": "tag"
        },
        {
          "editor": "trash",
          "viaja": "trash"
        },
        {
          "editor": "truck",
          "viaja": "truck"
        },
        {
          "editor": "upload",
          "viaja": "upload"
        },
        {
          "editor": "user",
          "viaja": "user"
        },
        {
          "editor": "users",
          "viaja": "users"
        },
        {
          "editor": "x",
          "viaja": "x"
        },
        {
          "editor": "x-circle",
          "viaja": "x-circle"
        },
        {
          "editor": "zap",
          "viaja": "zap"
        }
      ]
    },
    {
      "propiedad": "position",
      "dataType": "DTSelectScreenPosition",
      "multiple": false,
      "campo": "position",
      "valores": [
        {
          "editor": "top-left",
          "viaja": "top-left"
        },
        {
          "editor": "top-center",
          "viaja": "top-center"
        },
        {
          "editor": "top-right",
          "viaja": "top-right"
        },
        {
          "editor": "bottom-left",
          "viaja": "bottom-left"
        },
        {
          "editor": "bottom-center",
          "viaja": "bottom-center"
        },
        {
          "editor": "bottom-right",
          "viaja": "bottom-right"
        }
      ]
    }
  ],
  ejemplo: {
    "culture": "es-CO",
    "iconKey": "message",
    "actionLink": "https://wa.me/573001234567",
    "target": "_blank",
    "position": "bottom-left",
    "label": "Escribinos por WhatsApp"
  },
};

export const FORM_STEPPER_SYNHOST: ElementoSynHost<FormStepperProps> = {
  nombre: "form-stepper",
  tipo: "funcionalidad",
  record: "FormStepperProps",
  diccionario: ["Form.Messages","Form.Actions","Form.Validation.Required","Form.Placeholders.SelectOption","Form.Submit"],
  claves: ["Form.Actions.Apply","Form.Actions.Back","Form.Actions.Next","Form.Actions.Register","Form.Actions.RequestDemo","Form.Actions.Send","Form.Actions.Subscribe","Form.Messages.Error","Form.Messages.NetworkError","Form.Messages.NotFound","Form.Messages.Sending","Form.Messages.Success","Form.Placeholders.SelectOption","Form.Submit","Form.Validation.Required"],
  campos: ["formKey","steps","allowSkip","apiBase","honeypotField","prefillFromQuery"],
  listas: {"steps":["title","fields","description"]},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "formKey": "reserva-cita",
    "steps": [
      {
        "title": "Tu reserva",
        "fields": [
          {
            "name": "servicio",
            "label": "Servicio",
            "type": "select",
            "required": true,
            "placeholder": "Elige uno",
            "helpText": "Puedes cambiarlo después.",
            "options": [
              "Asesoría express",
              "Auditorio"
            ]
          }
        ],
        "description": "Elige el servicio y la fecha."
      }
    ],
    "allowSkip": true,
    "apiBase": "/api/forms",
    "honeypotField": "syn_hp",
    "prefillFromQuery": [
      "servicio"
    ]
  },
};

export const GOV_SYNHOST: ElementoSynHost<GovProps> = {
  nombre: "gov",
  tipo: "funcionalidad",
  record: "GovProps",
  diccionario: ["Gov.Tramite"],
  claves: ["Gov.Tramite.Action.Approve","Gov.Tramite.Action.Reject","Gov.Tramite.Action.RequestInfo","Gov.Tramite.Action.Resubmit","Gov.Tramite.Action.Take","Gov.Tramite.Actions.Hint","Gov.Tramite.Actions.Stale","Gov.Tramite.Actions.Waiting","Gov.Tramite.Consent.Accepted","Gov.Tramite.Consent.Declined","Gov.Tramite.Consent.Text","Gov.Tramite.Consent.Unknown","Gov.Tramite.Consent.Version","Gov.Tramite.Error.ActNotPrepared","Gov.Tramite.Error.Changed","Gov.Tramite.Error.Closed","Gov.Tramite.Error.NoOffer","Gov.Tramite.Error.NotAvailable","Gov.Tramite.Error.NotFound","Gov.Tramite.Error.Payment","Gov.Tramite.Error.Unfinished","Gov.Tramite.Notify.NeedsConsent","Gov.Tramite.Resubmit.Done","Gov.Tramite.Resubmit.Failed","Gov.Tramite.Resubmit.NoDocuments","Gov.Tramite.Resubmit.Note","Gov.Tramite.Resubmit.Title","Gov.Tramite.SignIn","Gov.Tramite.Take.Done","Gov.Tramite.Take.Failed","Gov.Tramite.Take.Hint","Gov.Tramite.Unavailable"],
  campos: ["heading","subheading","apiBase","camino","cabecera"],
  listas: {},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "heading": "Tus trámites, sin filas",
    "subheading": "Radica, paga la tasa y sigue tu expediente",
    "apiBase": "/api/gov",
    "camino": "directa",
    "cabecera": "secundaria"
  },
};

export const HERO_BANNER_SYNHOST: ElementoSynHost<HeroBannerProps> = {
  nombre: "hero-banner",
  tipo: "pieza",
  record: "HeroBannerProps",
  diccionario: ["Synhost.Hero"],
  claves: ["Synhost.Hero.Aria"],
  campos: ["title","subtitle","media","mediaAlt","ctaLabel","ctaLink"],
  listas: {},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "title": "Viví el Caribe colombiano",
    "subtitle": "Temporada 2026: vuelos y hoteles con el 20 % de descuento",
    "media": "/media/hero/playa-palomino.jpg?width=1600&format=webp&quality=80",
    "mediaAlt": "Playa de Palomino al atardecer",
    "ctaLabel": "Reservar ahora",
    "ctaLink": "/reservas"
  },
};

export const ICON_LABEL_SYNHOST: ElementoSynHost<IconLabelProps> = {
  nombre: "icon-label",
  tipo: "pieza",
  record: "IconLabelProps",
  diccionario: [],
  claves: [],
  campos: ["iconName","labelText"],
  listas: {},
  selectores: [
    {
      "propiedad": "iconKey",
      "dataType": "DTSelectIcono",
      "multiple": false,
      "campo": "iconName",
      "valores": [
        {
          "editor": "alert-circle",
          "viaja": "alert-circle"
        },
        {
          "editor": "alert-triangle",
          "viaja": "alert-triangle"
        },
        {
          "editor": "arrow-down",
          "viaja": "arrow-down"
        },
        {
          "editor": "arrow-left",
          "viaja": "arrow-left"
        },
        {
          "editor": "arrow-right",
          "viaja": "arrow-right"
        },
        {
          "editor": "arrow-up",
          "viaja": "arrow-up"
        },
        {
          "editor": "award",
          "viaja": "award"
        },
        {
          "editor": "bell",
          "viaja": "bell"
        },
        {
          "editor": "calendar",
          "viaja": "calendar"
        },
        {
          "editor": "check",
          "viaja": "check"
        },
        {
          "editor": "check-circle",
          "viaja": "check-circle"
        },
        {
          "editor": "chevron-down",
          "viaja": "chevron-down"
        },
        {
          "editor": "chevron-left",
          "viaja": "chevron-left"
        },
        {
          "editor": "chevron-right",
          "viaja": "chevron-right"
        },
        {
          "editor": "chevron-up",
          "viaja": "chevron-up"
        },
        {
          "editor": "clock",
          "viaja": "clock"
        },
        {
          "editor": "credit-card",
          "viaja": "credit-card"
        },
        {
          "editor": "download",
          "viaja": "download"
        },
        {
          "editor": "edit",
          "viaja": "edit"
        },
        {
          "editor": "external-link",
          "viaja": "external-link"
        },
        {
          "editor": "eye",
          "viaja": "eye"
        },
        {
          "editor": "file-text",
          "viaja": "file-text"
        },
        {
          "editor": "gift",
          "viaja": "gift"
        },
        {
          "editor": "globe",
          "viaja": "globe"
        },
        {
          "editor": "heart",
          "viaja": "heart"
        },
        {
          "editor": "help-circle",
          "viaja": "help-circle"
        },
        {
          "editor": "home",
          "viaja": "home"
        },
        {
          "editor": "image",
          "viaja": "image"
        },
        {
          "editor": "info",
          "viaja": "info"
        },
        {
          "editor": "lock",
          "viaja": "lock"
        },
        {
          "editor": "mail",
          "viaja": "mail"
        },
        {
          "editor": "map-pin",
          "viaja": "map-pin"
        },
        {
          "editor": "menu",
          "viaja": "menu"
        },
        {
          "editor": "message",
          "viaja": "message"
        },
        {
          "editor": "minus",
          "viaja": "minus"
        },
        {
          "editor": "phone",
          "viaja": "phone"
        },
        {
          "editor": "play",
          "viaja": "play"
        },
        {
          "editor": "plus",
          "viaja": "plus"
        },
        {
          "editor": "search",
          "viaja": "search"
        },
        {
          "editor": "settings",
          "viaja": "settings"
        },
        {
          "editor": "shield-check",
          "viaja": "shield-check"
        },
        {
          "editor": "shopping-cart",
          "viaja": "shopping-cart"
        },
        {
          "editor": "star",
          "viaja": "star"
        },
        {
          "editor": "tag",
          "viaja": "tag"
        },
        {
          "editor": "trash",
          "viaja": "trash"
        },
        {
          "editor": "truck",
          "viaja": "truck"
        },
        {
          "editor": "upload",
          "viaja": "upload"
        },
        {
          "editor": "user",
          "viaja": "user"
        },
        {
          "editor": "users",
          "viaja": "users"
        },
        {
          "editor": "x",
          "viaja": "x"
        },
        {
          "editor": "x-circle",
          "viaja": "x-circle"
        },
        {
          "editor": "zap",
          "viaja": "zap"
        }
      ]
    }
  ],
  ejemplo: {
    "culture": "es-CO",
    "iconName": "check",
    "labelText": "Envío gratis a todo el país"
  },
};

export const KPI_CARD_SYNHOST: ElementoSynHost<KpiCardProps> = {
  nombre: "kpi-card",
  tipo: "pieza",
  record: "KpiCardProps",
  diccionario: ["Synhost.Kpi"],
  claves: ["Synhost.Kpi.Aria","Synhost.Kpi.NoData","Synhost.Kpi.Sparkline","Synhost.Kpi.Trend.Down","Synhost.Kpi.Trend.Flat","Synhost.Kpi.Trend.Up"],
  campos: ["label","value","trend","deltaLabel","period"],
  listas: {},
  selectores: [
    {
      "propiedad": "kpiTrend",
      "dataType": "DTSelectKpiTrend",
      "multiple": false,
      "campo": "trend",
      "valores": [
        {
          "editor": "up",
          "viaja": "up"
        },
        {
          "editor": "down",
          "viaja": "down"
        },
        {
          "editor": "flat",
          "viaja": "flat"
        }
      ]
    }
  ],
  ejemplo: {
    "culture": "es-CO",
    "label": "Ventas del mes",
    "value": "1.234",
    "trend": "up",
    "deltaLabel": "+12 %",
    "period": "vs. agosto"
  },
};

export const LIGHTBOX_GALLERY_SYNHOST: ElementoSynHost<LightboxGalleryProps> = {
  nombre: "lightbox-gallery",
  tipo: "pieza",
  record: "LightboxGalleryProps",
  diccionario: ["Gallery"],
  claves: ["Gallery.Aria","Gallery.Close","Gallery.Download","Gallery.Empty","Gallery.Enlarge","Gallery.Enlarged","Gallery.ImageOf","Gallery.Next","Gallery.Previous","Gallery.Zoom"],
  campos: ["images","columns"],
  listas: {"images":["src","thumb","alt","caption"]},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "images": [
      {
        "src": "/media/casa/sala.jpg?width=1600&format=webp&quality=80",
        "thumb": "/media/casa/sala-t.jpg?width=400&format=webp&quality=80",
        "alt": "Sala con ventanal",
        "caption": "La sala"
      },
      {
        "src": "/media/casa/cocina.jpg?width=1600&format=webp&quality=80",
        "thumb": "/media/casa/cocina-t.jpg?width=400&format=webp&quality=80",
        "alt": "Cocina integral",
        "caption": "La cocina"
      }
    ],
    "columns": 2
  },
};

export const MAP_PIN_SYNHOST: ElementoSynHost<MapPinProps> = {
  nombre: "map-pin",
  tipo: "pieza",
  record: "MapPinProps",
  diccionario: ["Map","Common.Actions"],
  claves: ["Common.Actions.Back","Common.Actions.Close","Common.Actions.Collapse","Common.Actions.ContactUs","Common.Actions.Download","Common.Actions.Expand","Common.Actions.GetDirections","Common.Actions.GetStarted","Common.Actions.LearnMore","Common.Actions.Next","Common.Actions.Open","Common.Actions.Previous","Common.Actions.ReadMore","Common.Actions.SeeMore","Common.Actions.Share","Common.Actions.ViewAll","Map.Aria","Map.CenteredOn","Map.Error","Map.GetDirections","Map.Loading","Map.MoreAbout","Map.Pin","Map.Pins","Map.ViewLarger"],
  campos: ["centerLat","centerLng","zoomLevel","pins"],
  listas: {"pins":["lat","lng","label","description"]},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "centerLat": 4.711,
    "centerLng": -74.0721,
    "zoomLevel": 12,
    "pins": [
      {
        "lat": 4.6097,
        "lng": -74.0817,
        "label": "Oficina Bogotá",
        "description": "Carrera 7 # 71-21, piso 12"
      },
      {
        "lat": 6.2518,
        "lng": -75.5636,
        "label": "Oficina Medellín",
        "description": "El Poblado"
      }
    ]
  },
};

export const NOTIFICATION_TOAST_SYNHOST: ElementoSynHost<NotificationToastProps> = {
  nombre: "notification-toast",
  tipo: "pieza",
  record: "NotificationToastProps",
  diccionario: ["Notification"],
  claves: ["Notification.Aria.List","Notification.Dismiss","Notification.DismissAll","Notification.Empty","Notification.MarkAllRead","Notification.MarkRead","Notification.New"],
  campos: ["toasts","durationMs"],
  listas: {"toasts":["message","variant"]},
  selectores: [
    {
      "propiedad": "type",
      "dataType": "DTSelectToastType",
      "multiple": false,
      "campo": "toasts[].variant",
      "valores": [
        {
          "editor": "info",
          "viaja": "info"
        },
        {
          "editor": "success",
          "viaja": "success"
        },
        {
          "editor": "warning",
          "viaja": "warning"
        },
        {
          "editor": "error",
          "viaja": "error"
        },
        {
          "editor": "neutral",
          "viaja": "neutral"
        }
      ]
    }
  ],
  ejemplo: {
    "culture": "es-CO",
    "toasts": [
      {
        "message": "Tu pedido quedó confirmado.",
        "variant": "success"
      }
    ],
    "durationMs": 8000
  },
};

export const PROGRESS_BAR_SYNHOST: ElementoSynHost<ProgressBarProps> = {
  nombre: "progress-bar",
  tipo: "pieza",
  record: "ProgressBarProps",
  diccionario: ["ProgressBar"],
  claves: ["ProgressBar.Aria"],
  campos: ["value","max","label"],
  listas: {},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "value": 3,
    "max": 5,
    "label": "Pasos completados del registro"
  },
};

export const RANGE_SLIDER_SYNHOST: ElementoSynHost<RangeSliderProps> = {
  nombre: "range-slider",
  tipo: "pieza",
  record: "RangeSliderProps",
  diccionario: ["RangeSlider"],
  claves: ["RangeSlider.Aria","RangeSlider.Max","RangeSlider.Min"],
  campos: ["label","min","max","step","high"],
  listas: {},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "label": "Precio por noche",
    "min": 50000,
    "max": 500000,
    "step": 10000,
    "high": 250000
  },
};

export const RATING_STARS_SYNHOST: ElementoSynHost<RatingStarsProps> = {
  nombre: "rating-stars",
  tipo: "pieza",
  record: "RatingStarsProps",
  diccionario: ["Rating"],
  claves: ["Rating.AlreadyRated","Rating.Average","Rating.SelectStars","Rating.Stars.Aria","Rating.Submit","Rating.Success"],
  campos: ["value","max","label"],
  listas: {},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "value": 4,
    "max": 5,
    "label": "Valoración de los huéspedes"
  },
};

export const REALTY_SYNHOST: ElementoSynHost<RealtyProps> = {
  nombre: "realty",
  tipo: "funcionalidad",
  record: "RealtyProps",
  diccionario: ["Realty.Visit"],
  claves: ["Realty.Visit.Cancel","Realty.Visit.CancelAsk","Realty.Visit.CancelFailed","Realty.Visit.CancelNo","Realty.Visit.CancelTooLate","Realty.Visit.CancelYes","Realty.Visit.Cancelled","Realty.Visit.CancelledHeading","Realty.Visit.DefaultMode","Realty.Visit.FromEmail","Realty.Visit.InPast","Realty.Visit.InvalidSlot","Realty.Visit.NoAgenda","Realty.Visit.NoticeLabel","Realty.Visit.NoticeToAccount","Realty.Visit.OutsideHours","Realty.Visit.SessionRequired","Realty.Visit.SlotTaken","Realty.Visit.SlotsEmpty","Realty.Visit.SlotsFailed","Realty.Visit.SlotsLoading","Realty.Visit.Unavailable"],
  campos: ["heading","subheading","apiBase","defaultRatePercent","visitPath","zonaHoraria"],
  listas: {},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "heading": "Encuentra el lugar que estás buscando",
    "subheading": "Compra y arriendo, en lista y en mapa",
    "apiBase": "/api/realty",
    "defaultRatePercent": 12,
    "visitPath": "directa",
    "zonaHoraria": "America/Bogota"
  },
};

export const RESERVA_SYNHOST: ElementoSynHost<ReservaProps> = {
  nombre: "reserva",
  tipo: "funcionalidad",
  record: "ReservaProps",
  diccionario: ["Booking.Slot"],
  claves: ["Booking.Slot.Alternative","Booking.Slot.Back","Booking.Slot.Cancel","Booking.Slot.CancelQuestion","Booking.Slot.CancelUntil","Booking.Slot.CancelYes","Booking.Slot.Cancelled","Booking.Slot.CancelledDone","Booking.Slot.Check","Booking.Slot.Checking","Booking.Slot.Confirm","Booking.Slot.Confirmed","Booking.Slot.Day","Booking.Slot.Defaults.Heading","Booking.Slot.Duration","Booking.Slot.Errors.AlreadyCancelled","Booking.Slot.Errors.Busy","Booking.Slot.Errors.Expired","Booking.Slot.Errors.Generic","Booking.Slot.Errors.NotBookable","Booking.Slot.Errors.OutsideHours","Booking.Slot.Errors.Past","Booking.Slot.Errors.Payment","Booking.Slot.Errors.Taken","Booking.Slot.Errors.TooLate","Booking.Slot.Full","Booking.Slot.HeldUntil","Booking.Slot.ManageWithBusiness","Booking.Slot.Minutes","Booking.Slot.MyBookings","Booking.Slot.NoBookings","Booking.Slot.NoTimesLeft","Booking.Slot.NotConfigured","Booking.Slot.NothingCharged","Booking.Slot.Number","Booking.Slot.PastBookings","Booking.Slot.Pending","Booking.Slot.Quoting","Booking.Slot.RefundAll","Booking.Slot.Refunded","Booking.Slot.Reserve","Booking.Slot.Service","Booking.Slot.SignIn","Booking.Slot.States.Cancelled","Booking.Slot.States.Compensated","Booking.Slot.States.Compensating","Booking.Slot.States.CompensationFailed","Booking.Slot.States.Completed","Booking.Slot.States.Running","Booking.Slot.Time","Booking.Slot.Total","Booking.Slot.Unavailable","Booking.Slot.Upcoming"],
  campos: ["heading","subheading","servicio","servicios","enlaceAlternativo","camino","zona"],
  listas: {"servicios":["id","nombre","duracionMinutos","dias","abre","cierra","plazoCancelacionHoras"]},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "heading": "Reserva tu cita",
    "subheading": "Elige el día y la hora",
    "servicio": {
      "id": "51e3c7f8-96f8-4458-a650-5adec6126174",
      "nombre": "Masaje terapéutico · 60 min",
      "duracionMinutos": 60,
      "dias": [
        "Monday",
        "Wednesday",
        "Friday"
      ],
      "abre": "08:00",
      "cierra": "18:00",
      "plazoCancelacionHoras": 24
    },
    "servicios": [
      {
        "id": "51e3c7f8-96f8-4458-a650-5adec6126174",
        "nombre": "Masaje terapéutico · 60 min",
        "duracionMinutos": 60,
        "dias": [
          "Monday",
          "Wednesday",
          "Friday"
        ],
        "abre": "08:00",
        "cierra": "18:00",
        "plazoCancelacionHoras": 24
      }
    ],
    "enlaceAlternativo": "/booking/reservar/",
    "camino": "no-disponible",
    "zona": "America/Bogota"
  },
};

export const RICH_TOOLTIP_SYNHOST: ElementoSynHost<RichTooltipProps> = {
  nombre: "rich-tooltip",
  tipo: "pieza",
  record: "RichTooltipProps",
  diccionario: ["Common.Actions"],
  claves: ["Common.Actions.Back","Common.Actions.Close","Common.Actions.Collapse","Common.Actions.ContactUs","Common.Actions.Download","Common.Actions.Expand","Common.Actions.GetDirections","Common.Actions.GetStarted","Common.Actions.LearnMore","Common.Actions.Next","Common.Actions.Open","Common.Actions.Previous","Common.Actions.ReadMore","Common.Actions.SeeMore","Common.Actions.Share","Common.Actions.ViewAll"],
  campos: ["triggerText","body","placement"],
  listas: {},
  selectores: [
    {
      "propiedad": "placement",
      "dataType": "DTSelectPlacement",
      "multiple": false,
      "campo": "placement",
      "valores": [
        {
          "editor": "top",
          "viaja": "top"
        },
        {
          "editor": "bottom",
          "viaja": "bottom"
        },
        {
          "editor": "left",
          "viaja": "left"
        },
        {
          "editor": "right",
          "viaja": "right"
        }
      ]
    }
  ],
  ejemplo: {
    "culture": "es-CO",
    "triggerText": "Cuota de manejo",
    "body": "Cobro mensual por administrar la tarjeta. Se exonera con compras desde $ 300.000.",
    "placement": "bottom"
  },
};

export const SCROLL_TOP_SYNHOST: ElementoSynHost<ScrollTopProps> = {
  nombre: "scroll-top",
  tipo: "pieza",
  record: "ScrollTopProps",
  diccionario: ["ScrollTop"],
  claves: ["ScrollTop.Aria"],
  campos: ["scrollThreshold","position","label"],
  listas: {},
  selectores: [
    {
      "propiedad": "position",
      "dataType": "DTSelectScreenPosition",
      "multiple": false,
      "campo": "position",
      "valores": [
        {
          "editor": "top-left",
          "viaja": "bottom-left"
        },
        {
          "editor": "top-center",
          "viaja": "bottom-center"
        },
        {
          "editor": "top-right",
          "viaja": "bottom-right"
        },
        {
          "editor": "bottom-left",
          "viaja": "bottom-left"
        },
        {
          "editor": "bottom-center",
          "viaja": "bottom-center"
        },
        {
          "editor": "bottom-right",
          "viaja": "bottom-right"
        }
      ]
    }
  ],
  ejemplo: {
    "culture": "es-CO",
    "scrollThreshold": 400,
    "position": "bottom-left",
    "label": "Subir al inicio"
  },
};

export const SEARCH_BOX_SYNHOST: ElementoSynHost<SearchBoxProps> = {
  nombre: "search-box",
  tipo: "pieza",
  record: "SearchBoxProps",
  diccionario: [],
  claves: [],
  campos: ["placeholder","submitToPage"],
  listas: {},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "placeholder": "Buscar cursos por tema o nivel…",
    "submitToPage": true
  },
};

export const SELECT_MULTI_SYNHOST: ElementoSynHost<SelectMultiProps> = {
  nombre: "select-multi",
  tipo: "pieza",
  record: "SelectMultiProps",
  diccionario: ["SelectMulti","Common.States"],
  claves: ["Common.States.ComingSoon","Common.States.Error","Common.States.Loading","Common.States.New","Common.States.NoResults","Common.States.NotAvailable","Common.States.Optional","Common.States.Required","Common.States.Success","SelectMulti.Capacity","SelectMulti.Clear","SelectMulti.Options","SelectMulti.Placeholder","SelectMulti.Remove","SelectMulti.Search","SelectMulti.Selected.One","SelectMulti.Selected.Other","SelectMulti.Selection"],
  campos: ["label","options","maxSelections"],
  listas: {"options":["value","label","disabled"]},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "label": "Amenidades",
    "options": [
      {
        "value": "piscina",
        "label": "Piscina"
      },
      {
        "value": "gym",
        "label": "Gimnasio"
      },
      {
        "value": "bbq",
        "label": "Zona BBQ",
        "disabled": true
      }
    ],
    "maxSelections": 2
  },
};

export const SELLER_SYNHOST: ElementoSynHost<SellerProps> = {
  nombre: "seller",
  tipo: "funcionalidad",
  record: "SellerProps",
  diccionario: ["Seller.Operaciones"],
  claves: ["Seller.Operaciones.ActDeliver","Seller.Operaciones.ActFailed","Seller.Operaciones.ActInFlight","Seller.Operaciones.ActPrepare","Seller.Operaciones.ActShip","Seller.Operaciones.Cancel","Seller.Operaciones.CantDispatch","Seller.Operaciones.Carrier","Seller.Operaciones.Close","Seller.Operaciones.Delivered","Seller.Operaciones.Destination","Seller.Operaciones.DispatchUnavailable","Seller.Operaciones.LoadFailed","Seller.Operaciones.Loading","Seller.Operaciones.NoAddress","Seller.Operaciones.NoShipment","Seller.Operaciones.OrderDetail","Seller.Operaciones.OrdersEmpty","Seller.Operaciones.OutOfOrder","Seller.Operaciones.RefundConfirm","Seller.Operaciones.RefundConfirmAction","Seller.Operaciones.Retry","Seller.Operaciones.ReturnApprove","Seller.Operaciones.ReturnApproved","Seller.Operaciones.ReturnFailed","Seller.Operaciones.ReturnReceive","Seller.Operaciones.ReturnReceived","Seller.Operaciones.ReturnRefund","Seller.Operaciones.ReturnRefunded","Seller.Operaciones.ReturnReject","Seller.Operaciones.ReturnRejected","Seller.Operaciones.ReturnRequested","Seller.Operaciones.ReturnStillIn","Seller.Operaciones.ReturnsAll","Seller.Operaciones.ReturnsClosed","Seller.Operaciones.ReturnsOpen","Seller.Operaciones.Samples","Seller.Operaciones.ShipFirst","Seller.Operaciones.ShipOrder","Seller.Operaciones.ShipmentClosed","Seller.Operaciones.ShipmentUnavailable","Seller.Operaciones.SignIn","Seller.Operaciones.SignInAction","Seller.Operaciones.StaffOnly","Seller.Operaciones.StageAll","Seller.Operaciones.StageDelivered","Seller.Operaciones.StagePaid","Seller.Operaciones.StagePreparing","Seller.Operaciones.StageShipped","Seller.Operaciones.StillIn","Seller.Operaciones.Tracking","Seller.Operaciones.TrackingHint","Seller.Operaciones.TrackingInvalid","Seller.Operaciones.TrackingNumber","Seller.Operaciones.TryAgain","Seller.Operaciones.Unreconciled","Seller.Operaciones.ViewDetail"],
  campos: ["heading","subheading","apiBase","lecturasBase","zonaHoraria","vista","rutas"],
  listas: {"rutas":["vista","url"]},
  selectores: [
    {
      "propiedad": "vista",
      "dataType": "DTSelectVistaDeLaConsola",
      "multiple": false,
      "campo": "vista",
      "valores": [
        {
          "editor": "panel",
          "viaja": "panel"
        },
        {
          "editor": "publicar",
          "viaja": "publicar"
        },
        {
          "editor": "mensajes",
          "viaja": "mensajes"
        }
      ]
    }
  ],
  ejemplo: {
    "culture": "es-CO",
    "heading": "Tu negocio, en un solo panel",
    "subheading": "Ventas, publicaciones, mensajes y devoluciones",
    "apiBase": "/api/shop",
    "lecturasBase": "/api/lecturas/tienda",
    "zonaHoraria": "America/Bogota",
    "vista": "publicar",
    "rutas": [
      {
        "vista": "panel",
        "url": "/tienda/vender/"
      },
      {
        "vista": "mensajes",
        "url": "/tienda/vender/mensajes/"
      }
    ]
  },
};

export const SEPARATOR_SYNHOST: ElementoSynHost<SeparatorProps> = {
  nombre: "separator",
  tipo: "pieza",
  record: "SeparatorProps",
  diccionario: [],
  claves: [],
  campos: ["style"],
  listas: {},
  selectores: [
    {
      "propiedad": "style",
      "dataType": "DTSelectSeparatorStyle",
      "multiple": false,
      "campo": "style",
      "valores": [
        {
          "editor": "solid",
          "viaja": "solid"
        },
        {
          "editor": "dashed",
          "viaja": "dashed"
        },
        {
          "editor": "dotted",
          "viaja": "dotted"
        },
        {
          "editor": "double",
          "viaja": "double"
        },
        {
          "editor": "gradient",
          "viaja": "gradient"
        }
      ]
    }
  ],
  ejemplo: {
    "culture": "es-CO",
    "style": "dashed"
  },
};

export const SHARE_BAR_SYNHOST: ElementoSynHost<ShareBarProps> = {
  nombre: "share-bar",
  tipo: "pieza",
  record: "ShareBarProps",
  diccionario: ["Share"],
  claves: ["Share.Copied","Share.Copy","Share.CopyFailed","Share.Email","Share.Label","Share.Mail","Share.On"],
  campos: ["platforms","shareLink","shareTitle"],
  listas: {},
  selectores: [
    {
      "propiedad": "platforms",
      "dataType": "DTSelectSharePlatform",
      "multiple": true,
      "campo": "platforms[]",
      "valores": [
        {
          "editor": "facebook",
          "viaja": "facebook"
        },
        {
          "editor": "twitter",
          "viaja": "x"
        },
        {
          "editor": "linkedin",
          "viaja": "linkedin"
        },
        {
          "editor": "whatsapp",
          "viaja": "whatsapp"
        },
        {
          "editor": "telegram",
          "viaja": "telegram"
        },
        {
          "editor": "email",
          "viaja": "email"
        },
        {
          "editor": "reddit",
          "viaja": "reddit"
        },
        {
          "editor": "pinterest",
          "viaja": "pinterest"
        }
      ]
    }
  ],
  ejemplo: {
    "culture": "es-CO",
    "platforms": [
      "whatsapp",
      "x",
      "linkedin"
    ],
    "shareLink": "https://synergos.local/eventos/feria-del-libro-2026",
    "shareTitle": "Feria del libro 2026: programa completo"
  },
};

export const STEPPER_SYNHOST: ElementoSynHost<StepperProps> = {
  nombre: "stepper",
  tipo: "pieza",
  record: "StepperProps",
  diccionario: ["Stepper"],
  claves: ["Stepper.Aria","Stepper.Status.Active","Stepper.Status.Done","Stepper.Status.Pending","Stepper.Step","Stepper.Summary"],
  campos: ["steps","currentStep"],
  listas: {"steps":["title","description","id"]},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "steps": [
      {
        "title": "Datos",
        "description": "Tus datos de contacto",
        "id": "datos"
      },
      {
        "title": "Pago"
      },
      {
        "title": "Confirmación"
      }
    ],
    "currentStep": 1
  },
};

export const STOREFRONT_SYNHOST: ElementoSynHost<StorefrontProps> = {
  nombre: "storefront",
  tipo: "funcionalidad",
  record: "StorefrontProps",
  diccionario: ["Storefront.Purchase","Storefront.Cart"],
  claves: ["Storefront.Cart.Suggestions","Storefront.Purchase.ConfirmPending","Storefront.Purchase.Failed","Storefront.Purchase.InProgress","Storefront.Purchase.LinkSignIn","Storefront.Purchase.NotFound","Storefront.Purchase.NotOnSale","Storefront.Purchase.OrdersSignIn","Storefront.Purchase.OrdersUnavailable","Storefront.Purchase.OutOfStock","Storefront.Purchase.PaymentDeclined","Storefront.Purchase.PendingCancel","Storefront.Purchase.PendingCancelled","Storefront.Purchase.PendingFound","Storefront.Purchase.PendingResume","Storefront.Purchase.PromoExpired","Storefront.Purchase.PromoFixed","Storefront.Purchase.PromoRemoved","Storefront.Purchase.PromoTooMany","Storefront.Purchase.PromoUnknown","Storefront.Purchase.Refunded","Storefront.Purchase.Retry","Storefront.Purchase.SessionRequired","Storefront.Purchase.SignIn","Storefront.Purchase.SignInText","Storefront.Purchase.SignInTitle","Storefront.Purchase.TrackingUnavailable","Storefront.Purchase.Unavailable","Storefront.Purchase.Unknown"],
  campos: ["heading","subheading","apiBase","lecturasBase","purchasePath","shippingCountry","zonaHoraria","vista","filtros","rutas","cabecera","headingLevel","sinSesion"],
  listas: {"filtros":["campo","valor"],"rutas":["vista","url"]},
  selectores: [
    {
      "propiedad": "seleccion",
      "dataType": "DTSelectSeleccionDelCatalogo",
      "multiple": false,
      "campo": null,
      "valores": [
        {
          "editor": "ofertas",
          "viaja": null
        }
      ],
      "deDatos": true
    },
    {
      "propiedad": "vista",
      "dataType": "DTSelectVistaDeLaTienda",
      "multiple": false,
      "campo": "vista",
      "valores": [
        {
          "editor": "inicio",
          "viaja": "inicio"
        },
        {
          "editor": "catalogo",
          "viaja": "catalogo"
        },
        {
          "editor": "ficha",
          "viaja": "ficha"
        },
        {
          "editor": "carrito",
          "viaja": "carrito"
        },
        {
          "editor": "pago",
          "viaja": "pago"
        },
        {
          "editor": "confirmacion",
          "viaja": "confirmacion"
        },
        {
          "editor": "cuenta",
          "viaja": "cuenta"
        },
        {
          "editor": "vendedor",
          "viaja": "vendedor"
        }
      ]
    }
  ],
  ejemplo: {
    "culture": "es-CO",
    "heading": "Compra en nuestra tienda online",
    "subheading": "Catálogo, carrito y checkout",
    "apiBase": "/api/shop",
    "lecturasBase": "/api/lecturas/tienda",
    "purchasePath": "directa",
    "shippingCountry": "CO",
    "zonaHoraria": "America/Bogota",
    "vista": "catalogo",
    "filtros": [
      {
        "campo": "oferta",
        "valor": "En oferta"
      }
    ],
    "rutas": [
      {
        "vista": "inicio",
        "url": "/tienda/"
      },
      {
        "vista": "carrito",
        "url": "/tienda/carrito/"
      }
    ],
    "cabecera": "secundaria",
    "headingLevel": 1,
    "sinSesion": false
  },
};

export const TABS_SYNHOST: ElementoSynHost<TabsProps> = {
  nombre: "tabs",
  tipo: "pieza",
  record: "TabsProps",
  diccionario: [],
  claves: [],
  campos: ["tabs","initialTab"],
  listas: {"tabs":["label","id","content","disabled"]},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "tabs": [
      {
        "label": "Resumen",
        "id": "resumen",
        "content": "Lo esencial de la estadía."
      },
      {
        "label": "Precios",
        "id": "precios",
        "content": "Desde $120.000 por noche."
      },
      {
        "label": "Políticas",
        "id": "politicas",
        "content": "Próximamente.",
        "disabled": true
      }
    ],
    "initialTab": "precios"
  },
};

export const TAG_SYNHOST: ElementoSynHost<TagProps> = {
  nombre: "tag",
  tipo: "pieza",
  record: "TagProps",
  diccionario: ["Tag"],
  claves: ["Tag.Remove"],
  campos: ["label","color"],
  listas: {},
  selectores: [
    {
      "propiedad": "tagColor",
      "dataType": "DTSelectTagColor",
      "multiple": false,
      "campo": "color",
      "valores": [
        {
          "editor": "neutral",
          "viaja": "neutral"
        },
        {
          "editor": "brand",
          "viaja": "brand"
        },
        {
          "editor": "success",
          "viaja": "success"
        },
        {
          "editor": "warning",
          "viaja": "warning"
        },
        {
          "editor": "danger",
          "viaja": "danger"
        },
        {
          "editor": "info",
          "viaja": "info"
        }
      ]
    }
  ],
  ejemplo: {
    "culture": "es-CO",
    "label": "Oferta",
    "color": "success"
  },
};

export const TIMELINE_SYNHOST: ElementoSynHost<TimelineProps> = {
  nombre: "timeline",
  tipo: "pieza",
  record: "TimelineProps",
  diccionario: ["Timeline"],
  claves: ["Timeline.Aria","Timeline.Empty"],
  campos: ["events"],
  listas: {"events":["date","title","body"]},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "events": [
      {
        "date": "2019-03-01",
        "title": "Fundación",
        "body": "Abrimos la primera sede en Medellín."
      },
      {
        "date": "2024",
        "title": "Segunda sede",
        "body": "Llegamos a Bogotá."
      }
    ]
  },
};

export const TIMELINE_HORIZONTAL_SYNHOST: ElementoSynHost<TimelineHorizontalProps> = {
  nombre: "timeline-horizontal",
  tipo: "pieza",
  record: "TimelineHorizontalProps",
  diccionario: [],
  claves: [],
  campos: ["items","snapEnabled"],
  listas: {"items":["time","title","track","description"]},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "items": [
      {
        "time": "09:00",
        "title": "Apertura",
        "track": "Sala A",
        "description": "Bienvenida y agenda del día."
      },
      {
        "time": "10:30",
        "title": "Panel de cierre"
      }
    ],
    "snapEnabled": true
  },
};

export const TOUR_GUIDE_SYNHOST: ElementoSynHost<TourGuideProps> = {
  nombre: "tour-guide",
  tipo: "pieza",
  record: "TourGuideProps",
  diccionario: ["TourGuide","Common.Actions"],
  claves: ["Common.Actions.Back","Common.Actions.Close","Common.Actions.Collapse","Common.Actions.ContactUs","Common.Actions.Download","Common.Actions.Expand","Common.Actions.GetDirections","Common.Actions.GetStarted","Common.Actions.LearnMore","Common.Actions.Next","Common.Actions.Open","Common.Actions.Previous","Common.Actions.ReadMore","Common.Actions.SeeMore","Common.Actions.Share","Common.Actions.ViewAll","TourGuide.Done","TourGuide.Skip"],
  campos: ["steps","autoStart"],
  listas: {"steps":["target","title","body","placement"]},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "steps": [
      {
        "target": ".site-header",
        "title": "Bienvenido",
        "body": "Este es el menú principal.",
        "placement": "bottom"
      },
      {
        "target": "#buscar",
        "title": "Buscá",
        "body": "Encontrá cualquier cosa desde acá."
      }
    ],
    "autoStart": true
  },
};

export const TRAVEL_SHELL_SYNHOST: ElementoSynHost<TravelShellProps> = {
  nombre: "travel-shell",
  tipo: "funcionalidad",
  record: "TravelShellProps",
  diccionario: ["Travel.Booking"],
  claves: ["Travel.Booking.BadRequest","Travel.Booking.CancelPending","Travel.Booking.CancelledNoCharge","Travel.Booking.Generic","Travel.Booking.HoldExpired","Travel.Booking.ItemNotFulfilled","Travel.Booking.ItemTaken","Travel.Booking.MyBookingCancel","Travel.Booking.MyBookingCancelDone","Travel.Booking.MyBookingCancelFailed","Travel.Booking.MyBookingCancelledStatus","Travel.Booking.MyBookingConfirmCancel","Travel.Booking.MyBookingConfirmed","Travel.Booking.MyBookingHeading","Travel.Booking.MyBookingKeep","Travel.Booking.MyBookingNotFound","Travel.Booking.MyBookingReference","Travel.Booking.MyBookingRefundSummary","Travel.Booking.MyBookingStatus","Travel.Booking.MyBookingStay","Travel.Booking.MyBookingUnavailable","Travel.Booking.NoDates","Travel.Booking.NotBookable","Travel.Booking.NotConfirmable","Travel.Booking.NotFound","Travel.Booking.NothingFulfilled","Travel.Booking.PartRefunded","Travel.Booking.PartiallyConfirmed","Travel.Booking.PastTripsUnavailable","Travel.Booking.PaymentFailed","Travel.Booking.PriceUnavailable","Travel.Booking.ReadOnlyTrip","Travel.Booking.RefundIssued","Travel.Booking.RoomBadRequest","Travel.Booking.RoomNotBookable","Travel.Booking.RoomTaken","Travel.Booking.SignIn","Travel.Booking.SignInRequired","Travel.Booking.StaySignIn","Travel.Booking.StillPending","Travel.Booking.Unavailable"],
  campos: ["heading","subheading","apiBase","bookingPath","cabecera"],
  listas: {},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "heading": "Reserva tu próximo viaje",
    "subheading": "Vuelos, hoteles y paquetes",
    "apiBase": "/api/travel",
    "bookingPath": "directa",
    "cabecera": "secundaria"
  },
};

export const TREE_VIEW_SYNHOST: ElementoSynHost<TreeViewProps> = {
  nombre: "tree-view",
  tipo: "pieza",
  record: "TreeViewProps",
  diccionario: ["TreeView"],
  claves: ["TreeView.Aria","TreeView.Collapse","TreeView.Empty","TreeView.Expand"],
  campos: ["tree","expandAll","label"],
  listas: {"tree":["label","children","id","href","icon","expanded"]},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "tree": [
      {
        "label": "Productos",
        "children": [
          {
            "label": "Hogar",
            "children": [
              {
                "label": "Cocina"
              }
            ]
          },
          {
            "label": "Jardín"
          }
        ],
        "id": "productos",
        "icon": "tag",
        "expanded": true
      },
      {
        "label": "Servicios",
        "href": "/servicios"
      }
    ],
    "expandAll": true,
    "label": "Catálogo de la tienda"
  },
};

export const VIDEO_PLAYER_SYNHOST: ElementoSynHost<VideoPlayerProps> = {
  nombre: "video-player",
  tipo: "pieza",
  record: "VideoPlayerProps",
  diccionario: ["Media","Video"],
  claves: ["Media.Mute","Media.Pause","Media.Play","Media.Seek","Media.Time","Media.Unmute","Media.Volume","Video.Aria","Video.Empty","Video.ExitFullscreen","Video.Fullscreen","Video.Player"],
  campos: ["videoFile","posterImage"],
  listas: {},
  selectores: [],
  ejemplo: {
    "culture": "es-CO",
    "videoFile": "/media/propiedades/recorrido-casa-lago.mp4",
    "posterImage": "/media/propiedades/casa-lago-fachada.jpg?width=1600&format=webp&quality=80"
  },
};

/** Todos los elementos con contrato. Un spec exige que cada uno tenga su sanitizador ejecutado. */
export const ELEMENTOS_SYNHOST = [
  ACADEMY_SYNHOST,
  ACCORDION_SYNHOST,
  AGENDA_SYNHOST,
  ALQUILER_SYNHOST,
  APP_LAUNCHER_SYNHOST,
  AUDIO_PLAYER_SYNHOST,
  AVATAR_SYNHOST,
  AVATAR_GROUP_SYNHOST,
  BADGE_GROUP_SYNHOST,
  BLOGS_SYNHOST,
  BOOKING_WIZARD_SYNHOST,
  BREADCRUMB_SYNHOST,
  CAROUSEL_SYNHOST,
  CHART_BAR_SYNHOST,
  COLOR_PICKER_SYNHOST,
  COLOR_SWATCHES_SYNHOST,
  COOKIE_CONSENT_SYNHOST,
  COUNTDOWN_CLOCK_SYNHOST,
  COUNTDOWN_DIGITAL_SYNHOST,
  DATA_GRID_SYNHOST,
  DROPDOWN_SYNHOST,
  EHR_SYNHOST,
  EVENTOS_SYNHOST,
  FAB_SYNHOST,
  FORM_STEPPER_SYNHOST,
  GOV_SYNHOST,
  HERO_BANNER_SYNHOST,
  ICON_LABEL_SYNHOST,
  KPI_CARD_SYNHOST,
  LIGHTBOX_GALLERY_SYNHOST,
  MAP_PIN_SYNHOST,
  NOTIFICATION_TOAST_SYNHOST,
  PROGRESS_BAR_SYNHOST,
  RANGE_SLIDER_SYNHOST,
  RATING_STARS_SYNHOST,
  REALTY_SYNHOST,
  RESERVA_SYNHOST,
  RICH_TOOLTIP_SYNHOST,
  SCROLL_TOP_SYNHOST,
  SEARCH_BOX_SYNHOST,
  SELECT_MULTI_SYNHOST,
  SELLER_SYNHOST,
  SEPARATOR_SYNHOST,
  SHARE_BAR_SYNHOST,
  STEPPER_SYNHOST,
  STOREFRONT_SYNHOST,
  TABS_SYNHOST,
  TAG_SYNHOST,
  TIMELINE_SYNHOST,
  TIMELINE_HORIZONTAL_SYNHOST,
  TOUR_GUIDE_SYNHOST,
  TRAVEL_SHELL_SYNHOST,
  TREE_VIEW_SYNHOST,
  VIDEO_PLAYER_SYNHOST,
] as const;
