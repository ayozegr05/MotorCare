import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppIcon, type AppIconName } from '@/components/app-icon';
import {
  MintFieldRow,
  MintStandaloneInput,
  MintTextArea,
  MintValueButton,
  MintValueInput,
} from '@/components/mint-field';
import { CalendarPicker } from '@/components/calendar-picker';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { filterSuggestions } from '@/components/form-field';
import { ScreenHeader } from '@/components/screen-header';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import {
  MaxContentWidth,
  MinTouchTarget,
  MotorColors,
  Radii,
  Shadows,
  Spacing,
} from '@/constants/theme';
import { getDatabase } from '@/db/database';
import { recordBucket, type RecordBucket } from '@/features/maintenance/record-filter';
import {
  isPartComponentKey,
  PART_COMPONENT_KEYS,
  partComponentLabel,
  listConjunction,
  partComponentsIcon,
  partComponentsIcons,
  partComponentsLabel,
} from '@/features/maintenance/part-components';
import {
  PartComponentChips,
  PartWorkChips,
  ServiceLocationChips,
} from '@/features/maintenance/parts-fields';
import {
  deleteMaintenanceRecord,
  listUsedPartComponents,
  listUsedTireBrands,
  updateMaintenanceRecord,
} from '@/features/maintenance/repository';
import { oilFilterIncluded, tirePositionGroupKey } from '@/features/maintenance/types';
import {
  brakeRecordTitle,
  partRecordTitle,
  tireRecordTitle,
} from '@/features/maintenance/record-titles';
import { TIRE_BRANDS } from '@/features/maintenance/tire-brands';
import { mergeSuggestions } from '@/features/vehicles/vehicle-catalog';
import { axleIconFor, BrakeAxleChips, BrakeWorkChips } from '@/features/maintenance/brake-fields';
import {
  TirePositionSelector,
  TireSizeInput,
  TireWorkChips,
  displayTireBrand,
  displayTireSize,
  tirePositionsLabel,
} from '@/features/maintenance/tire-fields';
import { useMaintenanceRecord } from '@/features/maintenance/use-maintenance';
import {
  maintenanceRecordToFormValues,
  submitMaintenanceForm,
  type MaintenanceField,
  type MaintenanceFormValues,
} from '@/features/maintenance/validation';
import { formatDistance, groupOdometerInput } from '@/features/vehicles/units';
import type { AppLanguage } from '@/i18n';
import { CURRENCY_SYMBOLS, useCurrency } from '@/lib/currency';
import { isIsoDateShape } from '@/lib/date-iso';
import { formatCalendarDate, formatCurrency, formatLiters, groupAmountInput } from '@/lib/format';

const BUCKET_ICONS: Partial<Record<RecordBucket, AppIconName>> = {
  oil: 'oil',
  brakes: 'brakes',
  tires: 'tires',
  parts: 'partGeneric',
  workshop: 'workshop',
  inspection: 'workshop',
};

/** Detail rows whose value becomes an inline input in edit mode. */
type EditableField =
  | 'performedAt'
  | 'odometer'
  | 'oilType'
  | 'oilLiters'
  | 'brakeWork'
  | 'brakeAxle'
  | 'tireWork'
  | 'tirePositions'
  | 'tireBrand'
  | 'tireSize'
  | 'partComponents'
  | 'partWorks'
  | 'serviceLocation'
  | 'cost'
  | 'provider';

const EMPTY_FORM: MaintenanceFormValues = {
  category: 'oil',
  performedAt: '',
  odometer: '',
  cost: '',
  provider: '',
  atWorkshop: null,
  serviceLocation: 'unknown',
  notes: '',
  oilType: '',
  oilFilter: '',
  oilFilterIncluded: false,
  oilLiters: '',
  brakeWork: [],
  brakeAxle: null,
  tireWork: [],
  tirePositions: [],
  tireBrand: '',
  tireSize: '',
  partComponents: [],
  partCustom: '',
  partWorks: [],
};

export default function MaintenanceRecordScreen() {
  const { t, i18n } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const recordId = Number(id);
  const { vehicle, record, loading, error, refresh } = useMaintenanceRecord(recordId);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<MaintenanceFormValues>(EMPTY_FORM);
  const [initialForm, setInitialForm] = useState<MaintenanceFormValues | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<MaintenanceField, string>>>({});
  const [odometerEdited, setOdometerEdited] = useState(false);
  const [odometerFocused, setOdometerFocused] = useState(false);
  const [costFocused, setCostFocused] = useState(false);
  const [litersFocused, setLitersFocused] = useState(false);
  const [tireBrandFocused, setTireBrandFocused] = useState(false);
  const [usedTireBrands, setUsedTireBrands] = useState<string[]>([]);
  const [partComponentFocused, setPartComponentFocused] = useState(false);
  const [customPartMode, setCustomPartMode] = useState(false);
  const [usedPartComponents, setUsedPartComponents] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const language = (i18n.resolvedLanguage ?? i18n.language) as AppLanguage;
  const currency = useCurrency();

  // Tire-brand autocomplete for inline editing: brands the user already
  // saved lead the bundled catalog; a DB failure just leaves the catalog.
  useEffect(() => {
    let cancelled = false;
    Promise.resolve()
      .then(() => listUsedTireBrands(getDatabase()))
      .then((brands) => {
        if (!cancelled) setUsedTireBrands(brands);
      })
      .catch((loadError) => {
        console.error('Tire-brand suggestions could not be loaded', loadError);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Same suggestion plumbing for the "Otra pieza…" field: saved components
  // (most-used first) lead the catalog labels.
  useEffect(() => {
    let cancelled = false;
    Promise.resolve()
      .then(() => listUsedPartComponents(getDatabase()))
      .then((components) => {
        if (!cancelled) setUsedPartComponents(components);
      })
      .catch((loadError) => {
        console.error('Part-component suggestions could not be loaded', loadError);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const tireBrandCandidates = useMemo(
    () => mergeSuggestions(usedTireBrands.map(displayTireBrand), TIRE_BRANDS),
    [usedTireBrands],
  );
  const tireBrandSuggestions = tireBrandFocused
    ? filterSuggestions(tireBrandCandidates, form.tireBrand)
    : [];

  /* The "Otra pieza" input only opens when its chip is active — a stored
   * custom value activates it implicitly. It's additive to the catalog
   * chips: a record can mix picked parts and one typed part. */
  const partCustomActive = customPartMode || form.partCustom !== '';
  const partComponentCandidates = useMemo(() => {
    const seen = new Set<string>();
    const candidates: { label: string; value: string }[] = [];
    for (const component of usedPartComponents) {
      const label = partComponentLabel(component, t);
      if (!seen.has(label)) {
        seen.add(label);
        candidates.push({ label, value: component });
      }
    }
    for (const key of PART_COMPONENT_KEYS) {
      const label = t(`maintenance.partComponents.${key}`);
      if (!seen.has(label)) {
        seen.add(label);
        candidates.push({ label, value: key });
      }
    }
    return candidates;
  }, [usedPartComponents, t]);
  const partComponentSuggestions = partComponentFocused
    ? partComponentCandidates.filter(
        (candidate) =>
          !form.partComponents.includes(candidate.value) &&
          filterSuggestions([candidate.label], form.partCustom).length > 0,
      )
    : [];

  const dirty = initialForm !== null && JSON.stringify(form) !== JSON.stringify(initialForm);

  const setField = <K extends keyof MaintenanceFormValues>(
    key: K,
    value: MaintenanceFormValues[K],
  ) => {
    setForm((v) => ({ ...v, [key]: value }));
    setSaveError(null);
  };

  const startEditing = () => {
    if (!record || !vehicle) return;
    const initial = maintenanceRecordToFormValues(record, vehicle.preferredDistanceUnit);
    setForm(initial);
    setInitialForm(initial);
    setFieldErrors({});
    setOdometerEdited(false);
    setSaveError(null);
    setCustomPartMode(false);
    setEditing(true);
  };

  const requestExitEdit = () => {
    if (dirty) {
      setDiscarding(true);
    } else {
      setEditing(false);
    }
  };

  const saveRecord = async () => {
    if (!record || !vehicle) return;
    setSubmitting(true);
    setSaveError(null);
    const result = await submitMaintenanceForm(
      form,
      vehicle.id,
      vehicle.preferredDistanceUnit,
      (data) => {
        const { vehicleId: _vehicleId, ...fields } = data;
        updateMaintenanceRecord(getDatabase(), record.id, fields);
      },
      { edited: odometerEdited, originalKm: record.odometerKm },
    );
    setSubmitting(false);
    if (result.ok) {
      refresh();
      setEditing(false);
    } else if ('fieldErrors' in result && result.fieldErrors) {
      setFieldErrors(
        Object.fromEntries(
          Object.entries(result.fieldErrors).map(([field, code]) => [
            field,
            t(`validation.${code}`),
          ]),
        ),
      );
    } else {
      setSaveError(t('maintenance.saveError'));
    }
  };

  // Hardware back while editing returns to the read view (confirming first
  // when there are unsaved changes) instead of leaving the screen.
  useFocusEffect(
    useCallback(() => {
      if (!editing) return undefined;
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        requestExitEdit();
        return true;
      });
      return () => subscription.remove();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [editing, dirty]),
  );

  const deleteRecord = () => {
    if (!record) return;
    try {
      deleteMaintenanceRecord(getDatabase(), record.id);
      router.back();
    } catch (err) {
      // Stay on screen and surface a translated, retryable error.
      console.error('Maintenance record delete failed', err);
      setConfirming(false);
      setDeleteError(t('maintenance.deleteError'));
    }
  };

  const bucket = record ? recordBucket(record) : null;
  const isParts = record?.category === 'parts';
  /* A parts record's identity is its component — the hero/badge shows the
   * part's own icon (battery, spark plug…) even when the job was done at a
   * workshop and the record also surfaces under Taller. */
  const bucketIcon = isParts
    ? partComponentsIcon(record?.parts?.components)
    : bucket
      ? (BUCKET_ICONS[bucket] ?? 'wrench')
      : 'wrench';
  const recordTitle = record
    ? bucket === 'oil'
      ? t('maintenance.sectionOil')
      : record.category === 'brakes'
        ? brakeRecordTitle(record.brakes?.work, t)
        : record.category === 'tires'
          ? tireRecordTitle(record.tires?.work, t)
          : record.category === 'parts'
            ? partRecordTitle(record.parts, t)
            : t(`maintenance.categories.${bucket}`)
    : '';
  /* Compact fixed headers — derived multi-work titles are far too long for
   * the band. The hero names the works when there are one or two ("Cambio",
   * "Cambio y reparación"); three or more fall back to the generic name. */
  const isTires = record?.category === 'tires';
  const isBrakes = record?.category === 'brakes';
  const genericTitle = isTires
    ? t('maintenance.tireRecordGeneric')
    : isBrakes
      ? t('maintenance.brakeRecordGeneric')
      : isParts
        ? t('maintenance.partDetailGeneric')
        : recordTitle;
  const headerTitle = isTires || isBrakes || isParts ? genericTitle : recordTitle;
  const tireWorkLabels = isTires
    ? (record?.tires?.work ?? []).map((work) => t(`maintenance.tireWorks.${work}`))
    : [];
  const heroTitle = isTires
    ? tireWorkLabels.length >= 1 && tireWorkLabels.length <= 2
      ? tireWorkLabels.join(` ${listConjunction(t, tireWorkLabels.at(-1)!)} `)
      : genericTitle
    : recordTitle;

  /** Label:value rows inside the detail card — real saved values, '—'
   *  for empty optional fields. Oil-only fields appear for oil records. */
  type DetailRowIconKey =
    | 'date'
    | 'odometer'
    | 'oilType'
    | 'oilLiters'
    | 'brakeWork'
    | 'brakeAxle'
    | 'tireWork'
    | 'tirePositions'
    | 'tireBrand'
    | 'tireSize'
    | 'partComponents'
    | 'partWorks'
    | 'serviceLocation'
    | 'cost'
    | 'provider';
  const detailRowIcons: Record<DetailRowIconKey, AppIconName> = {
    date: 'calendarBold',
    odometer: 'odometer',
    oilType: 'oilBold',
    oilLiters: 'oilDropBold',
    brakeWork: 'brakes',
    brakeAxle: axleIconFor(record?.brakes?.axle ?? null),
    tireWork: 'wrench',
    tirePositions: 'carTop',
    tireBrand: 'tires',
    tireSize: 'ruler',
    partComponents: partComponentsIcon(record?.parts?.components),
    partWorks: 'wrench',
    serviceLocation: 'workshop',
    cost: 'coinsBold',
    provider: 'workshopBold',
  };
  const detailRows: {
    iconKey: DetailRowIconKey;
    iconSize?: number;
    label: string;
    value: string;
    field: EditableField;
    numeric?: boolean;
    /** Unit suffix shown inside the input box in edit mode (L, €, km…). */
    unit?: string;
    /** Long values (joined work/position lists) render stacked in read
     *  mode: label line on top, full-width mint box below — never a
     *  right-aligned column squeezed beside the label. */
    multiline?: boolean;
  }[] = record
    ? [
        {
          iconKey: 'date',
          label: t('maintenance.date'),
          value: formatCalendarDate(record.performedAt, language),
          field: 'performedAt',
        },
        {
          iconKey: 'odometer',
          label: t('maintenance.odometerLabel'),
          value:
            record.odometerKm !== null && vehicle
              ? formatDistance(record.odometerKm, vehicle.preferredDistanceUnit, language)
              : '—',
          field: 'odometer',
          numeric: true,
          unit: vehicle
            ? t(vehicle.preferredDistanceUnit === 'mi' ? 'units.mile' : 'units.kilometer')
            : undefined,
        },
        ...(record.category === 'oil'
          ? [
              {
                iconKey: 'oilType' as DetailRowIconKey,
                iconSize: 34,
                label: t('maintenance.oilTypeLabel'),
                value: record.oil?.oilType ?? '—',
                field: 'oilType' as EditableField,
              },
              {
                iconKey: 'oilLiters' as DetailRowIconKey,
                label: t('maintenance.quantity'),
                value:
                  record.oil?.liters !== null && record.oil?.liters !== undefined
                    ? formatLiters(record.oil.liters, language)
                    : '—',
                field: 'oilLiters' as EditableField,
                numeric: true,
                unit: 'L',
              },
            ]
          : []),
        ...(record.category === 'brakes'
          ? [
              {
                iconKey: 'brakeWork' as DetailRowIconKey,
                label: t('maintenance.brakeWorkLabel'),
                value: record.brakes?.work.length
                  ? record.brakes.work
                      .map((work) => t(`maintenance.brakeWorks.${work}`))
                      .join(' · ')
                  : '—',
                field: 'brakeWork' as EditableField,
                multiline: true,
              },
              {
                iconKey: 'brakeAxle' as DetailRowIconKey,
                label: t('maintenance.brakeAxleLabel'),
                value:
                  record.brakes?.axle != null
                    ? t(`maintenance.brakeAxles.${record.brakes.axle}`)
                    : '—',
                field: 'brakeAxle' as EditableField,
              },
            ]
          : []),
        ...(record.category === 'tires'
          ? [
              {
                iconKey: 'tireWork' as DetailRowIconKey,
                label: t('maintenance.tireWorkLabel'),
                value: record.tires?.work.length
                  ? record.tires.work.map((work) => t(`maintenance.tireWorks.${work}`)).join(' · ')
                  : '—',
                field: 'tireWork' as EditableField,
                multiline: true,
              },
              {
                iconKey: 'tirePositions' as DetailRowIconKey,
                label: t('maintenance.tirePositionsShort'),
                value: record.tires?.positions.length
                  ? tirePositionsLabel(record.tires.positions, t)
                  : '—',
                field: 'tirePositions' as EditableField,
                /* Grouped positions ("Los cuatro", "Delanteros y traseros")
                 * are short enough for the single-line label:value row;
                 * only arbitrary mixes go to the two-line block. */
                multiline: Boolean(
                  record.tires?.positions.length && !tirePositionGroupKey(record.tires.positions),
                ),
              },
              {
                iconKey: 'tireBrand' as DetailRowIconKey,
                label: t('maintenance.tireBrandLabel'),
                value: record.tires?.brand ? displayTireBrand(record.tires.brand) : '—',
                field: 'tireBrand' as EditableField,
              },
              {
                iconKey: 'tireSize' as DetailRowIconKey,
                label: t('maintenance.tireSizeLabel'),
                value: record.tires?.size ? displayTireSize(record.tires.size) : '—',
                field: 'tireSize' as EditableField,
              },
            ]
          : []),
        ...(record.category === 'parts'
          ? [
              {
                iconKey: 'partComponents' as DetailRowIconKey,
                label: t('maintenance.partComponentLabel'),
                value:
                  record.parts && record.parts.components.length > 0
                    ? partComponentsLabel(record.parts.components, t)
                    : '—',
                field: 'partComponents' as EditableField,
                /* Several components render as read chips under the label —
                 * same stacked layout as tires' "Qué se hizo". */
                multiline: true,
              },
              {
                iconKey: 'partWorks' as DetailRowIconKey,
                label: t('maintenance.partWorkLabel'),
                value:
                  record.parts && record.parts.works.length > 0
                    ? record.parts.works
                        .map((work) => t(`maintenance.partWorks.${work}`))
                        .join(' · ')
                    : '—',
                field: 'partWorks' as EditableField,
                /* Several works render as a wrapped label — same stacked
                 * layout as tires' "Qué se hizo". */
                multiline: true,
              },
              {
                iconKey: 'serviceLocation' as DetailRowIconKey,
                label: t('maintenance.serviceLocationLabel'),
                value: t(`maintenance.serviceLocations.${record.serviceLocation}`),
                field: 'serviceLocation' as EditableField,
              },
            ]
          : []),
        {
          iconKey: 'cost',
          label: t('maintenance.cost'),
          value: record.cost !== null ? formatCurrency(record.cost, currency, language) : '—',
          field: 'cost',
          numeric: true,
          unit: CURRENCY_SYMBOLS[currency],
        },
        {
          iconKey: 'provider',
          label: t('maintenance.providerLabel'),
          value: record.provider ?? '—',
          field: 'provider',
        },
      ]
    : [];

  return (
    <ThemedView style={styles.container}>
      {/* In-screen petroleum header per docs/DESIGN.md; stack header off. */}
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <ScreenHeader
          title={
            record
              ? editing
                ? t('maintenance.editRecord')
                : headerTitle
              : t('maintenance.recordDetail')
          }
          variant="compact"
          subtitle={
            vehicle
              ? `${record?.category === 'brakes' || record?.category === 'tires' || record?.category === 'parts' ? `${t(`maintenance.categories.${record.category}`)} · ` : ''}${vehicle.make} ${vehicle.model} ·`
              : undefined
          }
          subtitleTrailing={
            vehicle ? (
              <>
                <AppIcon name="odometer" size={18} color={`${MotorColors.onPetroleum}CC`} />
                <ThemedText type="small" style={styles.subtitleKm} numberOfLines={1}>
                  {formatDistance(vehicle.odometerKm, vehicle.preferredDistanceUnit, language)}
                </ThemedText>
              </>
            ) : undefined
          }
          onBack={editing ? requestExitEdit : router.back}
        />
        {loading ? (
          <ThemedView style={styles.centered}>
            <ActivityIndicator color={MotorColors.action} size="large" />
            <ThemedText type="small" themeColor="textSecondary">
              {t('states.loading')}
            </ThemedText>
          </ThemedView>
        ) : error ? (
          <ThemedView style={styles.centered}>
            <ThemedText type="smallBold">{t('states.errorTitle')}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.centeredText}>
              {t('maintenance.loadError')}
            </ThemedText>
            <Pressable
              onPress={refresh}
              accessibilityRole="button"
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
            >
              <ThemedText type="smallBold" style={styles.primaryButtonText}>
                {t('common.retry')}
              </ThemedText>
            </Pressable>
          </ThemedView>
        ) : !record ? (
          <ThemedView style={styles.centered}>
            <View style={styles.emptyIconWrap}>
              <AppIcon name="wrench" size={52} />
            </View>
            <ThemedText type="default" style={styles.emptyTitle}>
              {t('maintenance.notFound')}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.centeredText}>
              {vehicle ? t('maintenance.notFoundBody') : t('maintenance.noActiveBody')}
            </ThemedText>
            <Pressable
              onPress={() => router.back()}
              accessibilityRole="button"
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
            >
              <ThemedText type="smallBold" style={styles.primaryButtonText}>
                {t('common.back')}
              </ThemedText>
            </Pressable>
          </ThemedView>
        ) : (
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.card}>
              {/* Hero — big category badge + record title, centered. A
               * multi-part record gives each component its own mint badge
               * in a row — the more there are, the smaller they get so
               * they always fit one line; a single part keeps the
               * full-size badge. */}
              {isParts && record?.parts && record.parts.components.length > 1 ? (
                <View style={styles.heroBadgeRow}>
                  {(() => {
                    const icons = partComponentsIcons(record.parts.components, 6);
                    /* ≤3 badges stay big; 4+ shrink a bit and the row
                     * wraps into a second line instead of shrinking
                     * further. */
                    const badgeSize = icons.length >= 4 ? 54 : 68;
                    const iconSize = badgeSize - 6;
                    return icons.map((icon, index) => (
                      <View
                        key={`${icon}-${index}`}
                        style={[styles.heroBadgeSmall, { width: badgeSize, height: badgeSize }]}
                      >
                        <AppIcon name={icon} size={iconSize} color={MotorColors.petroleum} />
                      </View>
                    ));
                  })()}
                </View>
              ) : (
                <View style={[styles.heroBadge, bucket === 'oil' && styles.heroBadgeOil]}>
                  <AppIcon
                    name={bucketIcon}
                    size={81}
                    color={bucket === 'oil' ? MotorColors.warning : MotorColors.petroleum}
                  />
                </View>
              )}
              <ThemedText type="default" style={styles.heroTitle}>
                {heroTitle}
              </ThemedText>
              <View style={styles.rowsBlock}>
                {detailRows.map((row) => (
                  <View key={row.label}>
                    {editing && row.field === 'brakeWork' ? (
                      <BrakeWorkChips
                        value={form.brakeWork}
                        onChange={(work) => setField('brakeWork', work)}
                      />
                    ) : editing && row.field === 'brakeAxle' ? (
                      <BrakeAxleChips
                        value={form.brakeAxle}
                        onChange={(axle) => setField('brakeAxle', axle)}
                      />
                    ) : editing && row.field === 'tireWork' ? (
                      <TireWorkChips
                        value={form.tireWork}
                        onChange={(work) => setField('tireWork', work)}
                      />
                    ) : editing && row.field === 'partWorks' ? (
                      <PartWorkChips
                        value={form.partWorks}
                        onChange={(works) => setField('partWorks', works)}
                      />
                    ) : editing && row.field === 'serviceLocation' ? (
                      <ServiceLocationChips
                        value={form.serviceLocation}
                        onChange={(location) => setField('serviceLocation', location)}
                      />
                    ) : editing && row.field === 'partComponents' ? (
                      <View style={styles.partEditBlock}>
                        <PartComponentChips
                          value={form.partComponents}
                          customActive={partCustomActive}
                          onToggle={(key) =>
                            setField(
                              'partComponents',
                              form.partComponents.includes(key)
                                ? form.partComponents.filter((k) => k !== key)
                                : [...form.partComponents, key],
                            )
                          }
                          onCustomPress={() => {
                            if (partCustomActive) {
                              setCustomPartMode(false);
                              setField('partCustom', '');
                            } else {
                              setCustomPartMode(true);
                            }
                          }}
                        />
                        {partCustomActive ? (
                          <>
                            <MintStandaloneInput
                              value={form.partCustom}
                              onChangeText={(v) => setField('partCustom', v)}
                              placeholder={t('maintenance.partComponentPlaceholder')}
                              accessibilityLabel={row.label}
                              onFocus={() => setPartComponentFocused(true)}
                              onBlur={() => setTimeout(() => setPartComponentFocused(false), 150)}
                            />
                            {partComponentSuggestions.length > 0 ? (
                              <View style={styles.suggestionBox}>
                                {partComponentSuggestions.map((item, index) => (
                                  <Pressable
                                    key={item.value}
                                    onPress={() => {
                                      if (isPartComponentKey(item.value)) {
                                        if (!form.partComponents.includes(item.value)) {
                                          setField('partComponents', [
                                            ...form.partComponents,
                                            item.value,
                                          ]);
                                        }
                                      } else {
                                        setField('partCustom', item.value);
                                      }
                                    }}
                                    accessibilityRole="button"
                                    style={({ pressed }) => [
                                      styles.suggestionRow,
                                      index > 0 && styles.suggestionDivider,
                                      pressed && styles.suggestionPressed,
                                    ]}
                                  >
                                    <ThemedText type="small">{item.label}</ThemedText>
                                  </Pressable>
                                ))}
                              </View>
                            ) : null}
                          </>
                        ) : null}
                      </View>
                    ) : editing && row.field === 'tirePositions' ? (
                      <TirePositionSelector
                        value={form.tirePositions}
                        onChange={(positions) => setField('tirePositions', positions)}
                      />
                    ) : editing && row.field === 'tireSize' ? (
                      <MintFieldRow icon={detailRowIcons[row.iconKey]} label={`${row.label}:`}>
                        <TireSizeInput
                          value={form.tireSize}
                          onChange={(size) => setField('tireSize', size)}
                          accessibilityLabel={row.label}
                        />
                      </MintFieldRow>
                    ) : editing && row.field === 'tireBrand' ? (
                      <View>
                        <MintFieldRow icon={detailRowIcons[row.iconKey]} label={`${row.label}:`}>
                          <MintValueInput
                            value={form.tireBrand}
                            onChangeText={(v) => setField('tireBrand', v)}
                            accessibilityLabel={row.label}
                            onFocus={() => setTireBrandFocused(true)}
                            // Delayed blur: a tap on a suggestion must reach
                            // the Pressable before the list unmounts.
                            onBlur={() => setTimeout(() => setTireBrandFocused(false), 150)}
                          />
                        </MintFieldRow>
                        {tireBrandSuggestions.length > 0 ? (
                          <View style={styles.suggestionBox}>
                            {tireBrandSuggestions.map((item, index) => (
                              <Pressable
                                key={item}
                                onPress={() => setField('tireBrand', item)}
                                accessibilityRole="button"
                                style={({ pressed }) => [
                                  styles.suggestionRow,
                                  index > 0 && styles.suggestionDivider,
                                  pressed && styles.suggestionPressed,
                                ]}
                              >
                                <ThemedText type="small">{item}</ThemedText>
                              </Pressable>
                            ))}
                          </View>
                        ) : null}
                      </View>
                    ) : !editing && row.multiline ? (
                      isTires || isParts ? (
                        <View style={styles.multiBlock}>
                          <View style={styles.multiLabelRow}>
                            <AppIcon
                              name={detailRowIcons[row.iconKey]}
                              size={row.iconSize ?? 28}
                              color={MotorColors.actionDark}
                            />
                            <ThemedText type="default" style={styles.detailLabel}>
                              {`${row.label}:`}
                            </ThemedText>
                          </View>
                          {row.field === 'tireWork' && record.tires ? (
                            <View style={styles.readChipRow}>
                              {record.tires.work.map((work) => (
                                <View key={work} style={styles.readChip}>
                                  <ThemedText type="small" style={styles.readChipText}>
                                    {t(`maintenance.tireWorks.${work}`)}
                                  </ThemedText>
                                </View>
                              ))}
                            </View>
                          ) : row.field === 'partComponents' &&
                            record.parts &&
                            record.parts.components.length > 0 ? (
                            <View style={styles.readChipRow}>
                              {record.parts.components.map((component) => (
                                <View key={component} style={styles.readChip}>
                                  <ThemedText type="small" style={styles.readChipText}>
                                    {partComponentLabel(component, t)}
                                  </ThemedText>
                                </View>
                              ))}
                            </View>
                          ) : (
                            <ThemedText type="default" style={styles.multiBlockValue}>
                              {row.value}
                            </ThemedText>
                          )}
                        </View>
                      ) : (
                        <View style={styles.multiLabelRow}>
                          <AppIcon
                            name={detailRowIcons[row.iconKey]}
                            size={row.iconSize ?? 28}
                            color={MotorColors.actionDark}
                          />
                          <ThemedText type="default" style={styles.multiInline}>
                            <ThemedText type="default" style={styles.detailLabel}>
                              {`${row.label}: `}
                            </ThemedText>
                            {row.value}
                          </ThemedText>
                        </View>
                      )
                    ) : (
                      <MintFieldRow
                        icon={detailRowIcons[row.iconKey]}
                        iconSize={row.iconSize}
                        label={`${row.label}:`}
                      >
                        {editing ? (
                          row.field === 'performedAt' ? (
                            <MintValueButton
                              onPress={() => setDatePickerOpen(true)}
                              accessibilityLabel={t('maintenance.datePickerLabel')}
                              text={
                                isIsoDateShape(form.performedAt)
                                  ? formatCalendarDate(form.performedAt, language)
                                  : form.performedAt || t('maintenance.dateSelect')
                              }
                            />
                          ) : (
                            <MintValueInput
                              value={
                                // brakeWork/brakeAxle render as chips above —
                                // this input only ever sees the string fields.
                                row.field === 'odometer' && !odometerFocused
                                  ? groupOdometerInput(form.odometer, language)
                                  : (row.field === 'cost' && !costFocused) ||
                                      (row.field === 'oilLiters' && !litersFocused)
                                    ? groupAmountInput(
                                        form[row.field as 'cost' | 'oilLiters'],
                                        language,
                                      )
                                    : String(form[row.field] ?? '')
                              }
                              onChangeText={(v) => {
                                setField(
                                  row.field,
                                  row.field === 'odometer' ? v.replace(/\D/g, '') : v,
                                );
                                if (row.field === 'odometer') setOdometerEdited(true);
                              }}
                              keyboardType={row.numeric ? 'decimal-pad' : 'default'}
                              selectTextOnFocus
                              unit={row.unit}
                              accessibilityLabel={row.label}
                              onFocus={
                                row.field === 'odometer'
                                  ? () => setOdometerFocused(true)
                                  : row.field === 'cost'
                                    ? () => setCostFocused(true)
                                    : row.field === 'oilLiters'
                                      ? () => setLitersFocused(true)
                                      : undefined
                              }
                              onBlur={
                                row.field === 'odometer'
                                  ? () => setOdometerFocused(false)
                                  : row.field === 'cost'
                                    ? () => setCostFocused(false)
                                    : row.field === 'oilLiters'
                                      ? () => setLitersFocused(false)
                                      : undefined
                              }
                            />
                          )
                        ) : (
                          <ThemedText type="default" style={styles.detailValue}>
                            {row.value}
                          </ThemedText>
                        )}
                      </MintFieldRow>
                    )}
                    {editing && fieldErrors[row.field] ? (
                      <ThemedText type="small" style={styles.fieldError}>
                        {fieldErrors[row.field]}
                      </ThemedText>
                    ) : null}
                  </View>
                ))}
              </View>
              {record.oil ? (
                editing ? (
                  <Pressable
                    onPress={() => setField('oilFilterIncluded', !form.oilFilterIncluded)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: form.oilFilterIncluded }}
                    style={({ pressed }) => [styles.checkboxRow, pressed && styles.pressed]}
                  >
                    <AppIcon name="oilFilterBold" size={28} color={MotorColors.actionDark} />
                    <ThemedText type="smallBold" style={styles.checkboxLabel}>
                      {t('maintenance.oilFilterIncluded')}
                    </ThemedText>
                    <View
                      style={[
                        styles.checkboxBox,
                        form.oilFilterIncluded && styles.checkboxBoxChecked,
                      ]}
                    >
                      {form.oilFilterIncluded ? (
                        <ThemedText type="smallBold" style={styles.checkboxMark}>
                          {'✓'}
                        </ThemedText>
                      ) : null}
                    </View>
                  </Pressable>
                ) : oilFilterIncluded(record.oil) ? (
                  <View style={styles.filterPill}>
                    <ThemedText type="smallBold" style={styles.filterPillText} numberOfLines={1}>
                      {t('maintenance.filterIncludedPill')}
                    </ThemedText>
                  </View>
                ) : null
              ) : null}
              {editing ? (
                <View style={styles.notesBlock}>
                  <View style={styles.notesLabel}>
                    <AppIcon name="documentBold" size={28} color={MotorColors.actionDark} />
                    <ThemedText type="default" style={styles.detailLabel}>
                      {t('maintenance.notes')}
                    </ThemedText>
                  </View>
                  <MintTextArea
                    value={form.notes}
                    onChangeText={(v) => setField('notes', v)}
                    placeholder={t('maintenance.notesPlaceholder')}
                    accessibilityLabel={t('maintenance.notes')}
                  />
                </View>
              ) : record.notes ? (
                isTires || isParts ? (
                  <View style={styles.multiBlock}>
                    <View style={styles.multiLabelRow}>
                      <AppIcon name="documentBold" size={28} color={MotorColors.actionDark} />
                      <ThemedText type="default" style={styles.detailLabel}>
                        {t('maintenance.notes')}
                      </ThemedText>
                    </View>
                    <View style={styles.notesBox}>
                      <ThemedText type="default" style={styles.notesBoxText}>
                        {record.notes}
                      </ThemedText>
                    </View>
                  </View>
                ) : (
                  <View style={styles.multiLabelRow}>
                    <AppIcon name="documentBold" size={28} color={MotorColors.actionDark} />
                    <ThemedText type="default" style={styles.multiInline}>
                      <ThemedText type="default" style={styles.detailLabel}>
                        {`${t('maintenance.notes')}: `}
                      </ThemedText>
                      {record.notes}
                    </ThemedText>
                  </View>
                )
              ) : null}
              {deleteError ? (
                <ThemedText type="small" style={styles.errorText}>
                  {deleteError}
                </ThemedText>
              ) : null}
              {saveError ? (
                <ThemedText type="small" style={styles.errorText}>
                  {saveError}
                </ThemedText>
              ) : null}
              <View style={styles.actions}>
                {editing ? (
                  <>
                    <Pressable
                      onPress={saveRecord}
                      disabled={submitting}
                      accessibilityRole="button"
                      accessibilityLabel={t('common.save')}
                      style={({ pressed }) => [
                        styles.editButton,
                        pressed && styles.pressed,
                        submitting && styles.submitDisabled,
                      ]}
                    >
                      {submitting ? (
                        <ActivityIndicator color={MotorColors.surface} size="small" />
                      ) : (
                        <>
                          <ThemedText type="smallBold" style={styles.saveMark}>
                            {'✓'}
                          </ThemedText>
                          <ThemedText type="smallBold" style={styles.editButtonText}>
                            {t('common.save')}
                          </ThemedText>
                        </>
                      )}
                    </Pressable>
                    <Pressable
                      onPress={requestExitEdit}
                      accessibilityRole="button"
                      style={({ pressed }) => [styles.cancelButton, pressed && styles.pressed]}
                    >
                      <ThemedText type="smallBold" style={styles.cancelText}>
                        {t('common.cancel')}
                      </ThemedText>
                    </Pressable>
                  </>
                ) : (
                  <>
                    <Pressable
                      onPress={startEditing}
                      accessibilityRole="button"
                      accessibilityLabel={t('maintenance.editRecord')}
                      style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}
                    >
                      <AppIcon name="editBold" size={18} color={MotorColors.surface} />
                      <ThemedText type="smallBold" style={styles.editButtonText}>
                        {t('maintenance.editRecord')}
                      </ThemedText>
                    </Pressable>
                    <Pressable
                      onPress={() => setConfirming(true)}
                      accessibilityRole="button"
                      style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}
                    >
                      <AppIcon name="delete" size={18} color={MotorColors.error} />
                      <ThemedText type="smallBold" style={styles.deleteText}>
                        {t('maintenance.deleteRecord')}
                      </ThemedText>
                    </Pressable>
                  </>
                )}
              </View>
            </View>
          </ScrollView>
        )}
        <ConfirmDialog
          visible={confirming}
          destructive
          title={t('maintenance.deleteTitle')}
          message={t('maintenance.deleteMessage')}
          confirmLabel={t('common.delete')}
          cancelLabel={t('common.cancel')}
          onConfirm={deleteRecord}
          onCancel={() => setConfirming(false)}
        />
        <ConfirmDialog
          visible={discarding}
          title={t('maintenance.discardTitle')}
          message={t('maintenance.discardMessage')}
          confirmLabel={t('maintenance.discard')}
          cancelLabel={t('common.cancel')}
          onConfirm={() => {
            setDiscarding(false);
            setEditing(false);
          }}
          onCancel={() => setDiscarding(false)}
        />
        <CalendarPicker
          visible={datePickerOpen}
          value={form.performedAt}
          onSelect={(isoDate) => {
            setField('performedAt', isoDate);
            setDatePickerOpen(false);
          }}
          onCancel={() => setDatePickerOpen(false)}
        />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: MotorColors.background,
  },
  safeArea: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
  },
  scroll: {
    flex: 1,
  },
  content: {
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    backgroundColor: 'transparent',
  },
  centeredText: {
    textAlign: 'center',
  },
  subtitleKm: {
    color: `${MotorColors.onPetroleum}CC`,
  },
  card: {
    backgroundColor: MotorColors.surface,
    borderColor: MotorColors.border,
    borderWidth: 1,
    borderRadius: Radii.card,
    padding: Spacing.three,
    gap: Spacing.three,
    ...Shadows.card,
  },
  heroBadge: {
    width: 76,
    height: 76,
    borderRadius: Radii.medium,
    backgroundColor: `${MotorColors.action}1F`,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  /* Multi-part hero — one small mint badge per component, centered in a
   * row under the card title. */
  heroBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    gap: Spacing.two,
  },
  heroBadgeSmall: {
    borderRadius: Radii.medium,
    backgroundColor: `${MotorColors.action}1F`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBadgeOil: {
    backgroundColor: `${MotorColors.warning}26`,
  },
  heroTitle: {
    color: MotorColors.text,
    fontSize: 22,
    fontWeight: 700,
    textAlign: 'center',
  },
  rowsBlock: {
    gap: Spacing.two,
  },
  detailValue: {
    flex: 1,
    color: MotorColors.text,
    textAlign: 'right',
  },
  detailLabel: {
    color: MotorColors.text,
    fontWeight: 700,
  },
  multiBlock: {
    gap: Spacing.half,
  },
  multiLabelRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  multiInline: {
    flex: 1,
    color: MotorColors.text,
  },
  multiBlockValue: {
    color: MotorColors.text,
    marginLeft: 28 + Spacing.two,
  },
  readChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
    marginLeft: 28 + Spacing.two,
  },
  readChip: {
    backgroundColor: `${MotorColors.action}14`,
    borderWidth: 1,
    borderColor: MotorColors.border,
    borderRadius: Radii.small,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
  readChipText: {
    color: MotorColors.text,
  },
  notesBox: {
    borderWidth: 1,
    borderColor: MotorColors.border,
    borderRadius: Radii.small,
    backgroundColor: `${MotorColors.action}14`,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
  },
  notesBoxText: {
    color: MotorColors.text,
  },
  partEditBlock: {
    gap: Spacing.two,
  },
  suggestionBox: {
    marginTop: Spacing.one,
    borderRadius: Radii.medium,
    borderWidth: 1,
    borderColor: MotorColors.border,
    backgroundColor: MotorColors.surface,
    overflow: 'hidden',
  },
  suggestionRow: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  suggestionDivider: {
    borderTopWidth: 1,
    borderTopColor: MotorColors.border,
  },
  suggestionPressed: {
    backgroundColor: 'rgba(11, 143, 135, 0.12)',
  },
  fieldError: {
    color: MotorColors.error,
    textAlign: 'right',
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: MinTouchTarget,
    alignSelf: 'flex-start',
    marginTop: -Spacing.two,
    marginBottom: -Spacing.two,
  },
  checkboxBox: {
    width: 24,
    height: 24,
    borderRadius: Radii.small,
    borderWidth: 2,
    borderColor: MotorColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxBoxChecked: {
    backgroundColor: MotorColors.action,
    borderColor: MotorColors.action,
  },
  checkboxMark: {
    color: MotorColors.surface,
    fontSize: 14,
    lineHeight: 16,
  },
  checkboxLabel: {
    color: MotorColors.text,
  },
  saveMark: {
    color: MotorColors.surface,
    fontSize: 16,
  },
  cancelButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: MinTouchTarget,
    borderRadius: Radii.medium,
    backgroundColor: MotorColors.surface,
    borderColor: MotorColors.border,
    borderWidth: 1,
  },
  cancelText: {
    color: MotorColors.petroleum,
  },
  submitDisabled: {
    opacity: 0.7,
  },
  actions: {
    gap: Spacing.two,
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    borderRadius: Radii.medium,
    backgroundColor: MotorColors.action,
    minHeight: MinTouchTarget,
    ...Shadows.card,
  },
  editButtonText: {
    color: MotorColors.surface,
  },
  filterPill: {
    alignSelf: 'flex-start',
    backgroundColor: `${MotorColors.action}1F`,
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
  filterPillText: {
    color: MotorColors.action,
    fontSize: 14,
  },
  notesBlock: {
    gap: Spacing.half,
  },
  notesLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  primaryButton: {
    backgroundColor: MotorColors.action,
    borderRadius: Radii.medium,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    minHeight: MinTouchTarget,
  },
  primaryButtonText: {
    color: MotorColors.surface,
  },
  pressed: {
    opacity: 0.65,
  },
  deleteButton: {
    flexDirection: 'row',
    gap: Spacing.two,
    borderRadius: Radii.medium,
    backgroundColor: MotorColors.errorSurface,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: MinTouchTarget,
  },
  deleteText: {
    color: MotorColors.error,
  },
  errorText: {
    color: MotorColors.error,
    textAlign: 'center',
  },
  emptyIconWrap: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: `${MotorColors.petroleum}14`,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.two,
  },
  emptyTitle: {
    fontWeight: 700,
    color: MotorColors.text,
    textAlign: 'center',
  },
});
