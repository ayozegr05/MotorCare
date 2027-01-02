import { Image } from 'react-native';

import { MotorColors } from '@/constants/theme';

/**
 * Approved primary icon set — transparent petroleum PNGs (512×512) provided by
 * the project owner and kept under `assets/images/icons/primary/`.
 * Credits: assets/images/icons/ATTRIBUTION.md (pending owner confirmation).
 */
const SOURCES = {
  /** Oil change / oil maintenance. */
  oil: require('../../assets/images/icons/primary/oil.png'),
  /** Thicker stroke — detail/record field icons. */
  oilBold: require('../../assets/images/icons/primary/oil-bold.png'),
  /** Oil drop — the Aceite category tab. */
  oilDrop: require('../../assets/images/icons/primary/oil-drop.png'),
  /** Thicker stroke — detail/record field icons. */
  oilDropBold: require('../../assets/images/icons/primary/oil-drop-bold.png'),
  /** Oil filter. */
  oilFilter: require('../../assets/images/icons/primary/oil-filter.png'),
  /** Thicker stroke — detail/record field icons. */
  oilFilterBold: require('../../assets/images/icons/primary/oil-filter-bold.png'),
  /** Brakes category. */
  brakes: require('../../assets/images/icons/primary/brakes.png'),
  /** Axle/drivetrain — brakes "Eje" field. */
  axle: require('../../assets/images/icons/primary/axle.png'),
  /** Axle variants with the front/rear/both axles filled — selection state. */
  axleFront: require('../../assets/images/icons/primary/axle-front.png'),
  axleRear: require('../../assets/images/icons/primary/axle-rear.png'),
  axleBoth: require('../../assets/images/icons/primary/axle-both.png'),
  /** Tires category. */
  tires: require('../../assets/images/icons/primary/tires.png'),
  /** Top-down car — "Ubicación de los neumáticos" label icon. */
  carTop: require('../../assets/images/icons/primary/car-top.png'),
  /** Front-view car — shared asset with VehicleIcon, used as a field icon. */
  carFront: require('../../assets/images/vehicles/vehicle-car-petroleum.png'),
  /** Ruler — "Medida" (tire size) label icon. */
  ruler: require('../../assets/images/icons/primary/ruler.png'),
  /** Wrench — maintenance navigation and generic maintenance. */
  wrench: require('../../assets/images/icons/primary/wrench.png'),
  /** Slightly thickened wrench (~2px alpha dilation) — form field icons. */
  wrenchBold: require('../../assets/images/icons/primary/wrench-bold.png'),
  /** Bell — reminders navigation and reminders screen. */
  bell: require('../../assets/images/icons/primary/bell.png'),
  /** Slightly thickened bell (~2px alpha dilation) — form field icons. */
  bellBold: require('../../assets/images/icons/primary/bell-bold.png'),
  /** Eye — "Ver vehículo" menu action. */
  eye: require('../../assets/images/icons/primary/eye.png'),
  /** Swap arrows — "Cambiar vehículo" menu action. */
  swap: require('../../assets/images/icons/primary/swap.png'),
  /** Mechanic — the "Taller" (workshop repair) category. */
  workshop: require('../../assets/images/icons/primary/workshop.png'),
  /** Thicker stroke — detail/record field icons. */
  workshopBold: require('../../assets/images/icons/primary/workshop-bold.png'),
  /** Document — the "Documentación y vencimientos" section title. */
  document: require('../../assets/images/icons/primary/document.png'),
  /** Thicker stroke — detail/record field icons. */
  documentBold: require('../../assets/images/icons/primary/document-bold.png'),
  /** Coins — road tax (impuesto de circulación). */
  coins: require('../../assets/images/icons/primary/coins.png'),
  /** Thicker stroke — detail/record field icons. */
  coinsBold: require('../../assets/images/icons/primary/coins-bold.png'),
  /** Shield — insurance. */
  shield: require('../../assets/images/icons/primary/shield.png'),
  /** ITV plate — technical inspection row. */
  itv: require('../../assets/images/icons/primary/itv.png'),
  /** Calendar — next maintenance heading and date inputs. */
  calendar: require('../../assets/images/icons/primary/calendar.png'),
  /** Thicker stroke — detail/record field icons. */
  calendarBold: require('../../assets/images/icons/primary/calendar-bold.png'),
  /** History / records list — bolder-stroke variant (history-bold.png). */
  history: require('../../assets/images/icons/primary/history-bold.png'),
  /** Bulleted list — category index; finer-stroke variant (list-fine.png). */
  list: require('../../assets/images/icons/primary/list-fine.png'),
  /** Odometer / mileage — bolder-stroke variant (odometer-bold.png). */
  odometer: require('../../assets/images/icons/primary/odometer-bold.png'),
  /** Fuel — bolder-stroke variant of the pump art (fuel-bold.png). */
  fuel: require('../../assets/images/icons/primary/fuel-bold.png'),
  /** Pencil — edit vehicle/record actions. */
  edit: require('../../assets/images/icons/primary/edit.png'),
  /** Bolder-stroke pencil — the record detail "Editar registro" CTA. */
  editBold: require('../../assets/images/icons/primary/edit-bold.png'),

  /** Bin — bolder-stroke variant (delete-bold.png). */
  delete: require('../../assets/images/icons/primary/delete-bold.png'),
  /** Folder + cloud + arrow — the "Copia de seguridad" menu action. */
  backup: require('../../assets/images/icons/primary/backup.png'),
  /** Arrow leaving a box — the "Exportar datos" menu action. */
  export: require('../../assets/images/icons/primary/export.png'),
  /** Gear — Settings screen and its "Más" nav access. */
  settings: require('../../assets/images/icons/primary/settings.png'),
  /** Battery — "Pieza o componente" when the part is a battery. */
  partBattery: require('../../assets/images/icons/primary/part-battery.png'),
  /** Spark plug — part icon for spark plugs. */
  partSparkPlug: require('../../assets/images/icons/primary/part-spark-plug.png'),
  /** Ignition coil — part icon for coils. */
  partCoil: require('../../assets/images/icons/primary/part-coil.png'),
  /** Ignition cable set — part icon for cables. */
  partCables: require('../../assets/images/icons/primary/part-cables.png'),
  /** Distributor ("delco") — part icon for distributors. */
  partDistributor: require('../../assets/images/icons/primary/part-distributor.png'),
  /** Gear + belt — generic fallback for custom/unknown parts. */
  partGeneric: require('../../assets/images/icons/primary/part-generic.png'),
} as const;

export type AppIconName = keyof typeof SOURCES;

export interface AppIconProps {
  name: AppIconName;
  /** Rendered side in dp — the asset keeps its proportions via `contain`. */
  size?: number;
  /**
   * Optional dynamic tint (e.g. bottom-nav active/inactive or white on the
   * petroleum header). The source art is transparent and single-colour, so
   * tinting is safe; when omitted the approved petroleum colour is kept.
   */
  color?: string;
  /**
   * Accessible label. When omitted the icon is treated as decorative and
   * hidden from assistive technologies (the adjacent text identifies it).
   */
  accessibilityLabel?: string;
}

/**
 * Renders one approved primary icon. Decorative by default — pass an
 * `accessibilityLabel` only when the icon itself carries the meaning.
 */
export function AppIcon({ name, size = 24, color, accessibilityLabel }: AppIconProps) {
  return (
    <Image
      source={SOURCES[name]}
      style={[{ width: size, height: size }, color ? { tintColor: color } : null]}
      resizeMode="contain"
      accessibilityLabel={accessibilityLabel}
      accessibilityElementsHidden={!accessibilityLabel}
      importantForAccessibility={accessibilityLabel ? 'auto' : 'no'}
    />
  );
}

/** Petroleum tone of the source art — the untinted colour. */
export const APP_ICON_TINT = MotorColors.petroleum;
