import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppIcon, type AppIconName } from '@/components/app-icon';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { FormField } from '@/components/form-field';
import { MintStandaloneInput, MintValueInput } from '@/components/mint-field';
import { ScreenHeader } from '@/components/screen-header';
import { ChevronIcon } from '@/components/secondary-icons';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { VehicleIcon } from '@/components/vehicle-icon';
import {
  MaxContentWidth,
  MinTouchTarget,
  MotorColors,
  Radii,
  Shadows,
  Spacing,
} from '@/constants/theme';
import { getDatabase } from '@/db/database';
import {
  changeOilTimeUnit,
  DAYS_PER_MONTH,
  getOilMaintenanceConfig,
  oilConfigToFormValues,
  saveOilMaintenanceConfig,
  validateOilIntervals,
  type OilIntervalFormValues,
  type OilTimeUnit,
} from '@/features/maintenance/oil-intervals';
import { partComponentsIcon } from '@/features/maintenance/part-components';
import { workshopRecordTitle } from '@/features/maintenance/record-titles';
import {
  getLatestMaintenanceRecordForCategory,
  listMaintenanceRecordsForVehicle,
} from '@/features/maintenance/repository';
import type { MaintenanceRecord } from '@/features/maintenance/types';
import { matchRecordsForTitle } from '@/features/reminders/match-records';
import { REMINDER_KIND_ICONS } from '@/features/reminders/reminder-display';
import {
  createManualReminder,
  deleteManualReminder,
  getManualReminder,
  updateManualReminder,
} from '@/features/reminders/repository';
import {
  ReminderSheet,
  ReminderVehiclePickerSheet,
} from '@/features/reminders/reminder-components';
import { addCalendarDays } from '@/features/maintenance/oil-schedule';
import { addCalendarMonths } from '@/features/reminders/schedule';
import type { ReminderCadenceUnit, ReminderKind } from '@/features/reminders/types';
import { getVehicleById } from '@/features/vehicles/repository';
import type { Vehicle } from '@/features/vehicles/types';
import { formatDistance, groupOdometerInput, parseUserNumber } from '@/features/vehicles/units';
import { useGarage } from '@/features/vehicles/use-vehicles';
import type { AppLanguage } from '@/i18n';
import { localDateToIso } from '@/lib/date-iso';
import { formatCalendarDate } from '@/lib/format';

const REMINDER_TYPES: ReminderKind[] = ['oil', 'levelCheck', 'manual'];

/** Category → approved icon for the linked-record picker rows; parts get
 *  the component's own art when the record names a single component. */
const RECORD_CATEGORY_ICONS: Record<string, AppIconName> = {
  oil: 'oil',
  brakes: 'brakes',
  tires: 'tires',
  parts: 'partGeneric',
  inspection: 'workshop',
  other: 'wrench',
};

function recordIcon(record: MaintenanceRecord): AppIconName {
  if (record.category === 'parts' && record.parts?.components?.length) {
    return partComponentsIcon(record.parts.components);
  }
  return RECORD_CATEGORY_ICONS[record.category] ?? 'wrench';
}

/** Months/years (or months/days) as ONE connected control — a segmented
 *  pill, not loose chips: both halves share a single border and the
 *  selected half fills. */
function UnitSegments<T extends string>({
  options,
  selected,
  onSelect,
  label,
}: {
  options: readonly T[];
  selected: T;
  onSelect: (unit: T) => void;
  label: (unit: T) => string;
}) {
  return (
    <View style={styles.segmented}>
      {options.map((unit, index) => {
        const active = selected === unit;
        return (
          <Pressable
            key={unit}
            onPress={() => onSelect(unit)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [
              styles.segment,
              index > 0 && styles.segmentDivider,
              active && styles.segmentSelected,
              pressed && styles.pressed,
            ]}
          >
            <ThemedText
              type="smallBold"
              style={[styles.segmentText, active && styles.segmentTextSelected]}
            >
              {label(unit)}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Create/edit reminder form — REAL persistence.
 *
 * - **manual** rows write to the `reminders` table (create/update/delete).
 * - **oil / levelCheck** write their interval into the vehicle's oil
 *   maintenance config — the SAME row the vehicle's oil card edits. One
 *   value, two doors: editing here updates the card and vice versa. The
 *
 * In edit mode the vehicle and the kind are fixed: a reminder never morphs
 * into another kind, and moving one across vehicles is delete + recreate.
 */
export default function ReminderFormScreen() {
  const params = useLocalSearchParams<{
    edit?: string;
    kind?: string;
    vehicleId?: string;
    manualId?: string;
  }>();
  const editing = params.edit === '1';
  const editKind = (params.kind ?? 'manual') as ReminderKind;
  const { t, i18n } = useTranslation();
  const language = (i18n.resolvedLanguage ?? i18n.language) as AppLanguage;
  const { vehicles, activeVehicleIds } = useGarage();

  /* The picker lists the real garage vehicles (active first, non-archived
   * as a fallback). */
  const pickableVehicles =
    activeVehicleIds.length > 0
      ? vehicles.filter((v) => activeVehicleIds.includes(v.id))
      : vehicles.filter((v) => v.archivedAt === null);

  /* ---- edit-mode preloading (sync one-time reads) ---------------------- */
  const editData = useMemo(() => {
    if (!editing) return null;
    const db = getDatabase();
    const vehicleId = Number(params.vehicleId ?? 0);
    const vehicle = getVehicleById(db, vehicleId);
    if (!vehicle) return { vehicle: null };
    if (editKind === 'manual') {
      const row = getManualReminder(db, Number(params.manualId ?? 0));
      return { vehicle, manual: row };
    }
    return {
      vehicle,
      config: getOilMaintenanceConfig(db, vehicleId),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-time preload per param set
  }, []);

  const editVehicle = editData?.vehicle ?? null;

  const [vehicle, setVehicle] = useState<Vehicle | null>(editVehicle);
  const [vehiclePickerOpen, setVehiclePickerOpen] = useState(false);
  const selectedVehicle = editing ? editVehicle : (vehicle ?? pickableVehicles[0] ?? null);
  const [kind, setKind] = useState<ReminderKind>(editing ? editKind : 'manual');

  /* ---- manual-kind state ------------------------------------------------ */
  const editManual = editing && editKind === 'manual' ? (editData?.manual ?? null) : null;
  const [name, setName] = useState(editManual?.title ?? '');
  const [everyValue, setEveryValue] = useState(editManual ? String(editManual.cadenceValue) : '');
  const [everyUnit, setEveryUnit] = useState<ReminderCadenceUnit>(
    editManual?.cadenceUnit ?? 'months',
  );
  /* The cadence baseline, three honest states: a real linked record, the
   * explicit "start counting from today" choice, or nothing. Nothing is
   * ever silently written as if it were a maintenance. */
  type BaselineSelection =
    { kind: 'none' } | { kind: 'linked'; recordId: number } | { kind: 'startNow' };
  const [baseline, setBaseline] = useState<BaselineSelection>(() => {
    if (editManual?.lastRecordId != null)
      return { kind: 'linked', recordId: editManual.lastRecordId };
    if (editManual?.baselineOrigin === 'started_now') return { kind: 'startNow' };
    return { kind: 'none' };
  });
  /* Once the user picks anything by hand, auto-matching stops fighting
   * them. */
  const [baselineTouched, setBaselineTouched] = useState(false);
  const [linkPickerOpen, setLinkPickerOpen] = useState(false);
  /* ---- synced-kind state (oil / levelCheck) ----------------------------- */
  const syncedKind = kind !== 'manual';
  const editConfig = editing && editKind !== 'manual' ? (editData?.config ?? null) : null;
  const distanceUnit = selectedVehicle?.preferredDistanceUnit ?? 'km';

  const blankIntervals = (configValues?: OilIntervalFormValues): OilIntervalFormValues =>
    configValues ?? {
      oilType: '',
      oilChangeKm: '',
      oilChangeTime: '',
      oilChangeUnit: 'months',
      levelCheckTime: '',
      levelCheckUnit: 'months',
    };

  const [intervals, setIntervals] = useState<OilIntervalFormValues>(() =>
    editing && editKind !== 'manual'
      ? blankIntervals(
          oilConfigToFormValues(editConfig, editVehicle?.preferredDistanceUnit ?? 'km'),
        )
      : blankIntervals(),
  );

  const selectedVehicleId = selectedVehicle?.id ?? null;

  /* Create mode: switching vehicle or kind pre-fills the kind's intervals
   * from that vehicle's REAL config — the two-doors-one-value rule cuts
   * both ways. Runs in the selection handlers, never in an effect. */
  const prefillIntervals = (vehicleId: number, forKind: ReminderKind, unit: 'km' | 'mi') => {
    if (forKind === 'manual') return;
    const config = getOilMaintenanceConfig(getDatabase(), vehicleId);
    setIntervals(
      config
        ? oilConfigToFormValues(config, unit)
        : {
            oilType: '',
            oilChangeKm: '',
            oilChangeTime: '',
            oilChangeUnit: 'months',
            levelCheckTime: '',
            levelCheckUnit: 'months',
          },
    );
  };

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [kmFocused, setKmFocused] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [saveError, setSaveError] = useState(false);

  /* Latest oil record of the selected vehicle — the baseline the due-date
   * preview and the real schedule share. */
  const lastOilRecord = useMemo(
    () =>
      selectedVehicleId
        ? getLatestMaintenanceRecordForCategory(getDatabase(), selectedVehicleId, 'oil')
        : null,
    [selectedVehicleId],
  );

  /* Linkable maintenance records of the selected vehicle, most recent
   * first — the manual-kind baseline picker. */
  const vehicleRecords = useMemo(
    () =>
      selectedVehicleId ? listMaintenanceRecordsForVehicle(getDatabase(), selectedVehicleId) : [],
    [selectedVehicleId],
  );

  /* Title-driven matching, CREATE mode only: a strong match auto-selects
   * until the user chooses anything by hand; a vanishing match releases
   * the auto pick. Edit mode never auto-selects — a saved reminder always
   * carries an explicit baseline decision, and those are never overridden. */
  const matches = useMemo(
    () => (kind === 'manual' && name.trim() ? matchRecordsForTitle(name, vehicleRecords) : []),
    [kind, name, vehicleRecords],
  );
  /* The auto pick is DERIVED, never stored: until the user touches the
   * baseline, the effective baseline is the strongest match — live, so it
   * appears and releases as the title changes, with zero effects and zero
   * cascading renders. */
  const autoStrong = matches.find((m) => m.strength === 'strong')?.record ?? null;
  const autoAllowed = !baselineTouched && !editing;
  const effectiveBaseline: BaselineSelection = useMemo(
    () => (autoAllowed && autoStrong ? { kind: 'linked', recordId: autoStrong.id } : baseline),
    [autoAllowed, autoStrong, baseline],
  );
  const linkedRecord =
    effectiveBaseline.kind === 'linked'
      ? (vehicleRecords.find((r) => r.id === effectiveBaseline.recordId) ?? null)
      : null;
  const pickBaseline = (selection: BaselineSelection) => {
    setBaseline(selection);
    setBaselineTouched(true);
    setLinkPickerOpen(false);
    setErrors((current) => {
      if (!current.baseline) return current;
      const { baseline: _cleared, ...rest } = current;
      return rest;
    });
  };

  const setTimeUnit = (which: 'oilChange' | 'levelCheck', unit: OilTimeUnit) => {
    setIntervals((current) => changeOilTimeUnit(current, which, unit));
  };

  /* ---- validation + save ------------------------------------------------ */

  const saveManual = (): boolean => {
    if (!selectedVehicle) return false;
    const nextErrors: Record<string, string> = {};
    if (!name.trim()) {
      nextErrors.name = t('validation.required');
    }
    const cadence = parseUserNumber(everyValue.trim());
    if (!Number.isInteger(cadence) || cadence <= 0) {
      nextErrors.every = t('validation.invalidInterval');
    }
    /* The count must start from somewhere: a linked record or the explicit
     * start-from-today choice. Anything else refuses to save. */
    if (effectiveBaseline.kind === 'none') {
      nextErrors.baseline = t('reminders.baselineRequired');
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return false;
    }
    /* Baseline persistence — exactly two honest states:
     * - linked: the record id writes; any prior start point stays as the
     *   silent fallback in case the record is ever deleted.
     * - startNow: today + the vehicle's current odometer become the start
     *   point — NEVER presented as a maintenance. Editing a startNow row
     *   without touching the choice keeps the ORIGINAL start point. */
    let lastDoneAt = editManual?.lastDoneAt ?? null;
    let lastDoneKm = editManual?.lastDoneKm ?? null;
    let baselineOrigin = editManual?.baselineOrigin ?? null;
    let lastRecordId: number | null = null;
    if (effectiveBaseline.kind === 'linked') {
      lastRecordId = effectiveBaseline.recordId;
    } else if (effectiveBaseline.kind === 'startNow') {
      baselineOrigin = 'started_now';
      const continuing = editing && editManual?.baselineOrigin === 'started_now';
      if (!continuing) {
        lastDoneAt = localDateToIso(new Date());
        lastDoneKm = selectedVehicle.odometerKm ?? null;
      }
    }
    const draft = {
      vehicleId: selectedVehicle.id,
      title: name.trim(),
      notes: null,
      cadenceValue: cadence,
      cadenceUnit: everyUnit,
      lastDoneAt,
      lastDoneKm,
      lastRecordId,
      baselineOrigin,
    };
    const db = getDatabase();
    if (editing && editManual) {
      updateManualReminder(db, editManual.id, draft);
    } else {
      createManualReminder(db, draft);
    }
    return true;
  };

  const saveSynced = (): boolean => {
    if (!selectedVehicle) return false;
    const result = validateOilIntervals(intervals, distanceUnit);
    if (!result.success) {
      setErrors(
        Object.fromEntries(
          Object.keys(result.errors).map((field) => [field, t('validation.invalidInterval')]),
        ),
      );
      return false;
    }
    /* The kind must end up with at least one interval — an all-empty save
     * would delete the config row and the reminder with it, which is not
     * what "save" should silently do. */
    const hasOil = result.data.oilChangeKm !== null || result.data.oilChangeDays !== null;
    const hasLevel = result.data.levelCheckDays !== null;
    if ((kind === 'oil' && !hasOil) || (kind === 'levelCheck' && !hasLevel)) {
      setErrors({
        [kind === 'oil' ? 'oilChangeTime' : 'levelCheckTime']: t('reminders.intervalRequired'),
      });
      return false;
    }
    const db = getDatabase();
    const existing = getOilMaintenanceConfig(db, selectedVehicle.id) ?? {
      oilType: null,
      oilChangeKm: null,
      oilChangeDays: null,
      levelCheckKm: null,
      levelCheckDays: null,
    };
    const merged =
      kind === 'oil'
        ? {
            ...existing,
            oilChangeKm: result.data.oilChangeKm,
            oilChangeDays: result.data.oilChangeDays,
          }
        : { ...existing, levelCheckDays: result.data.levelCheckDays };
    saveOilMaintenanceConfig(db, selectedVehicle.id, merged);
    return true;
  };

  /* ---- unsaved-changes guard ---------------------------------------------
   * Same pattern as the maintenance form: any exit (header arrow, Cancelar,
   * hardware back) with unsaved changes asks first. The initial snapshot is
   * whatever the preload put into the state. */
  /* Captured once in state — refs may not be read during render (React
   * compiler rule), and the snapshot never changes after mount. */
  /* The baseline object snaps as a primitive key — object identities in the
   * serialized snapshot break the React compiler's memoization analysis. */
  const baselineKey = `${baseline.kind}:${baseline.kind === 'linked' ? baseline.recordId : ''}`;
  const [initialSnapshot] = useState(() =>
    JSON.stringify({
      name,
      everyValue,
      everyUnit,
      baselineKey,
      intervals,
      kind,
    }),
  );
  /* Plain derivations, no manual memoization: the React compiler could not
   * preserve a useMemo/useCallback chain built on this serialized snapshot
   * and bailed on the whole form. The cost — a BackHandler re-subscription
   * per render — is trivial on a form screen. */
  const dirty =
    JSON.stringify({
      name,
      everyValue,
      everyUnit,
      baselineKey,
      intervals,
      kind,
    }) !== initialSnapshot;
  const [discarding, setDiscarding] = useState(false);
  const requestExit = useCallback(() => {
    if (dirty) {
      setDiscarding(true);
    } else {
      router.back();
    }
  }, [dirty, setDiscarding]);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        requestExit();
        return true;
      });
      return () => subscription.remove();
    }, [requestExit]),
  );

  const onSave = () => {
    setErrors({});
    setSaveError(false);
    try {
      const ok = kind === 'manual' ? saveManual() : saveSynced();
      if (ok) {
        router.back();
      }
    } catch (error) {
      console.error('Reminder could not be saved', error);
      setSaveError(true);
    }
  };

  const onDelete = () => {
    if (!editManual) return;
    try {
      deleteManualReminder(getDatabase(), editManual.id);
      setConfirmingDelete(false);
      router.back();
    } catch (error) {
      console.error('Reminder could not be deleted', error);
      setConfirmingDelete(false);
      setSaveError(true);
    }
  };

  /* ---- live due-date preview -------------------------------------------- */
  const previewDate = useMemo(() => {
    if (kind === 'manual') {
      const baselineDate =
        effectiveBaseline.kind === 'linked' && linkedRecord
          ? linkedRecord.performedAt.slice(0, 10)
          : effectiveBaseline.kind === 'startNow'
            ? editing && editManual?.baselineOrigin === 'started_now' && editManual.lastDoneAt
              ? editManual.lastDoneAt
              : localDateToIso(new Date())
            : null;
      if (!baselineDate) return null;
      const cadence = parseUserNumber(everyValue.trim());
      if (!Number.isInteger(cadence) || cadence <= 0) return null;
      if (everyUnit === 'weeks') {
        return addCalendarDays(baselineDate, cadence * 7);
      }
      return addCalendarMonths(baselineDate, everyUnit === 'years' ? cadence * 12 : cadence);
    }
    if (!lastOilRecord) return null;
    const text = kind === 'oil' ? intervals.oilChangeTime : intervals.levelCheckTime;
    const unit = kind === 'oil' ? intervals.oilChangeUnit : intervals.levelCheckUnit;
    const parsed = parseUserNumber(text.trim());
    if (!Number.isInteger(parsed) || parsed <= 0) return null;
    const days = unit === 'months' ? parsed * DAYS_PER_MONTH : parsed;
    return addCalendarDays(lastOilRecord.performedAt.slice(0, 10), days);
  }, [
    kind,
    effectiveBaseline,
    linkedRecord,
    editManual,
    editing,
    everyValue,
    everyUnit,
    lastOilRecord,
    intervals,
  ]);

  /* ---- static edit-mode rows -------------------------------------------- */
  const vehicleRowStatic = editing;

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <ScreenHeader
          title={t(editing ? 'reminders.editTitle' : 'reminders.createTitle')}
          variant="compact"
          subtitle={t('reminders.formSubtitle')}
          onBack={requestExit}
        />
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.card}>
            <View style={styles.heroBadge}>
              <AppIcon
                name={editing ? REMINDER_KIND_ICONS[editKind] : REMINDER_KIND_ICONS[kind]}
                size={44}
                color={MotorColors.actionDark}
              />
            </View>
            <ThemedText type="smallBold" style={styles.heroTitle}>
              {editing
                ? editKind === 'manual'
                  ? (editManual?.title ?? t('reminders.editTitle'))
                  : t(`reminders.type_${editKind}`)
                : t('reminders.newReminder')}
            </ThemedText>

            {/* Vehículo — picker in create mode, static row in edit mode. */}
            <View style={styles.field}>
              <View style={styles.mintLabelRow}>
                <AppIcon name="carFront" size={24} color={MotorColors.actionDark} />
                <ThemedText type="default" style={styles.mintLabel}>
                  {`${t('reminders.vehicleLabel')}:`}
                </ThemedText>
              </View>
              <Pressable
                onPress={vehicleRowStatic ? undefined : () => setVehiclePickerOpen(true)}
                accessibilityRole={vehicleRowStatic ? undefined : 'button'}
                disabled={vehicleRowStatic}
                style={({ pressed }) => [
                  styles.selector,
                  !vehicleRowStatic && pressed && styles.pressed,
                ]}
              >
                {selectedVehicle ? (
                  <VehicleIcon variant={selectedVehicle.vehicleType} size={28} />
                ) : null}
                <ThemedText type="default" style={styles.selectorValue} numberOfLines={1}>
                  {selectedVehicle ? `${selectedVehicle.make} ${selectedVehicle.model}` : ''}
                </ThemedText>
                {vehicleRowStatic ? null : (
                  <ChevronIcon size={18} color={MotorColors.textSecondary} />
                )}
              </Pressable>
            </View>

            {/* Tipo de recordatorio — picker in create mode only. */}
            {!editing ? (
              <View style={styles.field}>
                <View style={styles.mintLabelRow}>
                  <AppIcon
                    name={REMINDER_KIND_ICONS[kind]}
                    size={24}
                    color={MotorColors.actionDark}
                  />
                  <ThemedText type="default" style={styles.mintLabel}>
                    {`${t('reminders.typeLabel')}:`}
                  </ThemedText>
                </View>
                <View style={styles.typeRow}>
                  {REMINDER_TYPES.map((type) => {
                    const selected = kind === type;
                    return (
                      <Pressable
                        key={type}
                        onPress={() => {
                          setKind(type);
                          if (selectedVehicleId) {
                            prefillIntervals(selectedVehicleId, type, distanceUnit);
                          }
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        style={({ pressed }) => [
                          styles.typeCard,
                          selected && styles.typeCardSelected,
                          pressed && styles.pressed,
                        ]}
                      >
                        <AppIcon
                          name={REMINDER_KIND_ICONS[type]}
                          size={30}
                          color={selected ? MotorColors.actionDark : MotorColors.petroleum}
                        />
                        <ThemedText type="smallBold" style={styles.typeCardText}>
                          {t(`reminders.type_${type}`)}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
                {syncedKind ? (
                  <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
                    {t('reminders.typeSyncHint')}
                  </ThemedText>
                ) : null}
              </View>
            ) : null}

            {kind === 'manual' && !(editing && editKind !== 'manual') ? (
              <>
                <View style={styles.fieldBlock}>
                  <View style={styles.mintLabelRow}>
                    <AppIcon name="bellBold" size={24} color={MotorColors.actionDark} />
                    <ThemedText type="default" style={styles.mintLabel}>
                      {`${t('reminders.nameLabel')}:`}
                    </ThemedText>
                  </View>
                  <MintStandaloneInput
                    value={name}
                    onChangeText={setName}
                    placeholder={t('reminders.namePlaceholder')}
                    accessibilityLabel={t('reminders.nameLabel')}
                  />
                  {errors.name ? (
                    <ThemedText type="small" style={styles.fieldError}>
                      {errors.name}
                    </ThemedText>
                  ) : null}
                </View>
                <View style={styles.fieldBlock}>
                  <View style={styles.mintLabelRow}>
                    <AppIcon name="calendarBold" size={24} color={MotorColors.actionDark} />
                    <ThemedText type="default" style={styles.mintLabel}>
                      {`${t('reminders.repeatEvery')}:`}
                    </ThemedText>
                  </View>
                  <View style={styles.everyRow}>
                    <UnitSegments
                      options={['weeks', 'months', 'years'] as const}
                      selected={everyUnit}
                      onSelect={setEveryUnit}
                      label={(unit) => t(`reminders.unit_${unit}`)}
                    />
                    <View style={styles.cadenceInput}>
                      <MintValueInput
                        value={everyValue}
                        onChangeText={setEveryValue}
                        keyboardType="number-pad"
                        accessibilityLabel={t('reminders.repeatEvery')}
                      />
                    </View>
                  </View>
                  {errors.every ? (
                    <ThemedText type="small" style={styles.fieldError}>
                      {errors.every}
                    </ThemedText>
                  ) : null}
                </View>
                <View style={styles.field}>
                  <View style={styles.mintLabelRow}>
                    <AppIcon name="history" size={24} color={MotorColors.actionDark} />
                    <ThemedText type="default" style={styles.mintLabel}>
                      {`${t('reminders.previousLabel')}:`}
                    </ThemedText>
                  </View>
                  <Pressable
                    onPress={() => setLinkPickerOpen(true)}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.selector, pressed && styles.pressed]}
                  >
                    {effectiveBaseline.kind === 'linked' && linkedRecord ? (
                      <AppIcon
                        name={recordIcon(linkedRecord)}
                        size={22}
                        color={MotorColors.petroleum}
                      />
                    ) : null}
                    {effectiveBaseline.kind === 'startNow' ? (
                      <AppIcon name="calendar" size={22} color={MotorColors.petroleum} />
                    ) : null}
                    <View style={styles.linkValue}>
                      <ThemedText
                        type="default"
                        style={
                          effectiveBaseline.kind !== 'none'
                            ? styles.linkValueTitle
                            : [styles.linkValueTitle, styles.linkPlaceholder]
                        }
                        numberOfLines={1}
                      >
                        {effectiveBaseline.kind === 'linked' && linkedRecord
                          ? workshopRecordTitle(linkedRecord, t)
                          : effectiveBaseline.kind === 'startNow'
                            ? t('reminders.startNow')
                            : t('reminders.previousNone')}
                      </ThemedText>
                      {effectiveBaseline.kind === 'linked' && linkedRecord ? (
                        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                          {formatCalendarDate(linkedRecord.performedAt.slice(0, 10), language)}
                          {linkedRecord.odometerKm != null
                            ? ` · ${formatDistance(linkedRecord.odometerKm, distanceUnit, language)}`
                            : ''}
                        </ThemedText>
                      ) : null}
                      {effectiveBaseline.kind === 'startNow' ? (
                        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                          {formatCalendarDate(
                            editing &&
                              editManual?.baselineOrigin === 'started_now' &&
                              editManual.lastDoneAt
                              ? editManual.lastDoneAt
                              : localDateToIso(new Date()),
                            language,
                          )}
                          {selectedVehicle?.odometerKm != null
                            ? ` · ${formatDistance(selectedVehicle.odometerKm, distanceUnit, language)}`
                            : ''}
                        </ThemedText>
                      ) : null}
                    </View>
                    <ChevronIcon size={18} color={MotorColors.textSecondary} />
                  </Pressable>
                  {errors.baseline && effectiveBaseline.kind === 'none' ? (
                    <ThemedText type="small" style={styles.fieldError}>
                      {errors.baseline}
                    </ThemedText>
                  ) : null}
                  <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
                    {effectiveBaseline.kind === 'startNow'
                      ? t('reminders.startNowHint')
                      : t('reminders.previousHint')}
                  </ThemedText>
                </View>
              </>
            ) : null}

            {syncedKind || (editing && editKind !== 'manual') ? (
              <>
                {/* Interval inputs — write into the SAME config the vehicle's
                 * oil card edits. One value, two doors. */}
                {(editing ? editKind : kind) === 'oil' ? (
                  <>
                    <View style={styles.field}>
                      <ThemedText type="smallBold" style={styles.label}>
                        {t('maintenance.intervalOilChangeTime')}
                      </ThemedText>
                      <View style={styles.everyRow}>
                        <UnitSegments
                          options={['months', 'days'] as const}
                          selected={intervals.oilChangeUnit}
                          onSelect={(unit) => setTimeUnit('oilChange', unit)}
                          label={(unit) => t(`units.${unit}`)}
                        />
                        <View style={styles.everyInput}>
                          <FormField
                            label={t('maintenance.intervalOilChangeTime')}
                            hideLabel
                            value={intervals.oilChangeTime}
                            onChangeText={(text) =>
                              setIntervals((c) => ({ ...c, oilChangeTime: text }))
                            }
                            keyboardType="number-pad"
                            maxLength={3}
                            error={errors.oilChangeTime ?? null}
                          />
                        </View>
                      </View>
                    </View>
                    <FormField
                      label={t('maintenance.intervalOilChangeKm', {
                        unit: distanceUnit === 'mi' ? t('units.miles') : t('units.kilometres'),
                      })}
                      value={
                        kmFocused
                          ? intervals.oilChangeKm
                          : groupOdometerInput(intervals.oilChangeKm, language)
                      }
                      onChangeText={(text) =>
                        setIntervals((c) => ({ ...c, oilChangeKm: text.replace(/\D/g, '') }))
                      }
                      keyboardType="number-pad"
                      selectTextOnFocus
                      error={errors.oilChangeKm ?? null}
                      onFocus={() => setKmFocused(true)}
                      onBlur={() => setKmFocused(false)}
                    />
                  </>
                ) : (
                  <View style={styles.field}>
                    <ThemedText type="smallBold" style={styles.label}>
                      {t('maintenance.intervalLevelCheckTime')}
                    </ThemedText>
                    <View style={styles.everyRow}>
                      <UnitSegments
                        options={['months', 'days'] as const}
                        selected={intervals.levelCheckUnit}
                        onSelect={(unit) => setTimeUnit('levelCheck', unit)}
                        label={(unit) => t(`units.${unit}`)}
                      />
                      <View style={styles.everyInput}>
                        <FormField
                          label={t('maintenance.intervalLevelCheckTime')}
                          hideLabel
                          value={intervals.levelCheckTime}
                          onChangeText={(text) =>
                            setIntervals((c) => ({ ...c, levelCheckTime: text }))
                          }
                          keyboardType="number-pad"
                          maxLength={3}
                          error={errors.levelCheckTime ?? null}
                        />
                      </View>
                    </View>
                  </View>
                )}
                <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
                  {t('reminders.syncNotice')}
                </ThemedText>
              </>
            ) : null}

            {previewDate ? (
              <View style={styles.infoPill}>
                <AppIcon name="calendar" size={18} color={MotorColors.actionDark} />
                <ThemedText type="smallBold" style={styles.infoPillText}>
                  {t('reminders.nextLabel', { date: formatCalendarDate(previewDate, language) })}
                </ThemedText>
              </View>
            ) : null}

            {saveError ? (
              <ThemedText type="small" style={styles.errorText}>
                {t('states.errorTitle')}
              </ThemedText>
            ) : null}

            <Pressable
              onPress={onSave}
              accessibilityRole="button"
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
            >
              <ThemedText type="smallBold" style={styles.primaryButtonText}>
                {t('reminders.saveReminder')}
              </ThemedText>
            </Pressable>
            <Pressable
              onPress={requestExit}
              accessibilityRole="button"
              style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
            >
              <ThemedText type="smallBold" style={styles.secondaryButtonText}>
                {t('common.cancel')}
              </ThemedText>
            </Pressable>
            {editing && editKind === 'manual' && editManual ? (
              <Pressable
                onPress={() => setConfirmingDelete(true)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}
              >
                <ThemedText type="smallBold" style={styles.deleteButtonText}>
                  {t('common.delete')}
                </ThemedText>
              </Pressable>
            ) : null}
          </View>
        </ScrollView>

        {/* Baseline picker — "Mantenimiento anterior": the honest
         * start-from-today choice, then real records with the
         * title-driven suggestions leading when they exist. */}
        <ReminderSheet visible={linkPickerOpen} onClose={() => setLinkPickerOpen(false)}>
          <ThemedText type="smallBold" style={styles.sheetTitle}>
            {t('reminders.previousPickerTitle')}
          </ThemedText>
          <ScrollView style={styles.linkList} nestedScrollEnabled>
            <Pressable
              onPress={() => pickBaseline({ kind: 'startNow' })}
              accessibilityRole="button"
              accessibilityState={{ selected: effectiveBaseline.kind === 'startNow' }}
              style={({ pressed }) => [
                styles.linkRow,
                effectiveBaseline.kind === 'startNow' && styles.linkRowSelected,
                pressed && styles.pressed,
              ]}
            >
              <AppIcon
                name="calendar"
                size={24}
                color={
                  effectiveBaseline.kind === 'startNow'
                    ? MotorColors.actionDark
                    : MotorColors.petroleum
                }
              />
              <View style={styles.linkValue}>
                <ThemedText type="smallBold" style={styles.linkRowTitle} numberOfLines={1}>
                  {t('reminders.startNow')}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
                  {t('reminders.startNowPickerNote')}
                </ThemedText>
              </View>
            </Pressable>
            {matches.length > 0 ? (
              <ThemedText type="smallBold" themeColor="textSecondary" style={styles.linkSection}>
                {t('reminders.relatedSection')}
              </ThemedText>
            ) : null}
            {matches.map(({ record }) => {
              const selected =
                effectiveBaseline.kind === 'linked' && effectiveBaseline.recordId === record.id;
              return (
                <Pressable
                  key={`match-${record.id}`}
                  onPress={() => pickBaseline({ kind: 'linked', recordId: record.id })}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [
                    styles.linkRow,
                    selected && styles.linkRowSelected,
                    pressed && styles.pressed,
                  ]}
                >
                  <AppIcon
                    name={recordIcon(record)}
                    size={24}
                    color={selected ? MotorColors.actionDark : MotorColors.petroleum}
                  />
                  <View style={styles.linkValue}>
                    <ThemedText type="smallBold" style={styles.linkRowTitle} numberOfLines={1}>
                      {workshopRecordTitle(record, t)}
                    </ThemedText>
                    <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                      {formatCalendarDate(record.performedAt.slice(0, 10), language)}
                      {record.odometerKm != null
                        ? ` · ${formatDistance(record.odometerKm, distanceUnit, language)}`
                        : ''}
                    </ThemedText>
                  </View>
                </Pressable>
              );
            })}
            {matches.length === 0 && vehicleRecords.length > 0 ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.linkEmpty}>
                {t('reminders.noRelated')}
              </ThemedText>
            ) : null}
            {vehicleRecords.length === 0 ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.linkEmpty}>
                {t('reminders.previousPickerEmpty')}
              </ThemedText>
            ) : null}
          </ScrollView>
        </ReminderSheet>

        <ReminderVehiclePickerSheet
          visible={vehiclePickerOpen}
          vehicles={pickableVehicles}
          selectedId={selectedVehicle?.id ?? 0}
          language={language}
          onSelect={(selected) => {
            setVehicle(selected);
            setVehiclePickerOpen(false);
            /* Records belong to the vehicle — switching it invalidates any
             * baseline picked before, and auto-matching may re-propose for
             * the new vehicle's records. */
            setBaseline({ kind: 'none' });
            setBaselineTouched(false);
            if (!editing) {
              prefillIntervals(selected.id, kind, selected.preferredDistanceUnit);
            }
          }}
          onClose={() => setVehiclePickerOpen(false)}
        />
        <ConfirmDialog
          visible={discarding}
          title={t('maintenance.discardTitle')}
          message={t('maintenance.discardMessage')}
          confirmLabel={t('maintenance.discard')}
          cancelLabel={t('common.cancel')}
          onConfirm={() => {
            setDiscarding(false);
            router.back();
          }}
          onCancel={() => setDiscarding(false)}
        />
        <ConfirmDialog
          visible={confirmingDelete}
          destructive
          title={t('reminders.deleteTitle')}
          message={t('reminders.deleteMessage')}
          confirmLabel={t('common.delete')}
          cancelLabel={t('common.cancel')}
          onConfirm={onDelete}
          onCancel={() => setConfirmingDelete(false)}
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
  list: {
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.six,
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
    alignSelf: 'center',
    width: 72,
    height: 72,
    borderRadius: Radii.card,
    backgroundColor: `${MotorColors.action}14`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    color: MotorColors.text,
    fontSize: 20,
    textAlign: 'center',
  },
  field: {
    gap: Spacing.one,
  },
  label: {
    color: MotorColors.text,
  },
  selector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Radii.small,
    borderWidth: 1,
    borderColor: MotorColors.border,
    backgroundColor: `${MotorColors.action}14`,
    paddingHorizontal: Spacing.three,
    minHeight: MinTouchTarget,
  },
  selectorValue: {
    flex: 1,
    color: MotorColors.text,
  },
  sheetTitle: {
    color: MotorColors.text,
    fontSize: 18,
    textAlign: 'center',
    marginBottom: Spacing.two,
  },
  linkValue: {
    flex: 1,
    gap: 1,
  },
  linkValueTitle: {
    color: MotorColors.text,
  },
  linkPlaceholder: {
    color: MotorColors.textSecondary,
  },
  linkList: {
    flexGrow: 0,
    maxHeight: 320,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Radii.medium,
    borderWidth: 1,
    borderColor: MotorColors.border,
    backgroundColor: MotorColors.surface,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    minHeight: MinTouchTarget,
    marginBottom: Spacing.two,
  },
  linkRowSelected: {
    borderColor: MotorColors.action,
    backgroundColor: `${MotorColors.action}14`,
  },
  linkRowTitle: {
    color: MotorColors.text,
  },
  linkEmpty: {
    textAlign: 'center',
    paddingVertical: Spacing.three,
  },
  linkSection: {
    marginTop: Spacing.one,
    marginBottom: Spacing.one,
    textTransform: 'uppercase',
    fontSize: 11,
    letterSpacing: 0.6,
  },
  typeRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  typeCard: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    borderRadius: Radii.medium,
    borderWidth: 1,
    borderColor: MotorColors.border,
    backgroundColor: MotorColors.surface,
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.one,
    minHeight: MinTouchTarget,
  },
  typeCardSelected: {
    borderColor: MotorColors.action,
    backgroundColor: `${MotorColors.action}1F`,
  },
  typeCardText: {
    color: MotorColors.text,
    fontSize: 13,
    textAlign: 'center',
  },
  hint: {
    marginTop: Spacing.one,
  },
  everyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  everyInput: {
    width: 90,
  },
  cadenceInput: {
    width: 56,
  },
  fieldBlock: {
    gap: Spacing.two,
  },
  mintLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  mintLabel: {
    color: MotorColors.text,
    fontWeight: 700,
  },
  segmented: {
    flexDirection: 'row',
    borderRadius: Radii.small,
    borderWidth: 1,
    borderColor: MotorColors.border,
    backgroundColor: MotorColors.surface,
    overflow: 'hidden',
  },
  segment: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.two,
    minHeight: MinTouchTarget,
  },
  segmentDivider: {
    borderLeftWidth: 1,
    borderLeftColor: MotorColors.border,
  },
  segmentSelected: {
    backgroundColor: MotorColors.action,
  },
  segmentText: {
    color: MotorColors.text,
  },
  segmentTextSelected: {
    color: MotorColors.surface,
  },
  infoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Radii.medium,
    backgroundColor: `${MotorColors.action}14`,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  infoPillText: {
    color: MotorColors.text,
  },
  activeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    minHeight: MinTouchTarget,
  },
  primaryButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: MinTouchTarget,
    borderRadius: Radii.medium,
    backgroundColor: MotorColors.action,
  },
  primaryButtonText: {
    color: MotorColors.surface,
  },
  secondaryButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: MinTouchTarget,
    borderRadius: Radii.medium,
    borderWidth: 1,
    borderColor: MotorColors.border,
    backgroundColor: MotorColors.surface,
  },
  secondaryButtonText: {
    color: MotorColors.text,
  },
  deleteButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: MinTouchTarget,
    borderRadius: Radii.medium,
    borderWidth: 1,
    borderColor: `${MotorColors.error}33`,
    backgroundColor: MotorColors.errorSurface,
  },
  deleteButtonText: {
    color: MotorColors.error,
  },
  errorText: {
    color: MotorColors.error,
    textAlign: 'center',
  },
  fieldError: {
    color: MotorColors.error,
    marginTop: Spacing.one,
  },
  pressed: {
    opacity: 0.65,
  },
});
