import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import { ComingSoonTag } from '@/components/coming-soon';
import { DotsIcon } from '@/components/nav-icons';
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
import { OilScheduleCard } from '@/features/maintenance/oil-schedule-card';
import { computeOilSchedule } from '@/features/maintenance/oil-schedule';
import {
  filterRecordsByCategory,
  MAINTENANCE_FILTERS,
  recordBucket,
  type RecordBucket,
} from '@/features/maintenance/record-filter';
import { oilFilterIncluded } from '@/features/maintenance/types';
import { useOilMaintenance, useVehicleRecords } from '@/features/maintenance/use-maintenance';
import { formatDistance } from '@/features/vehicles/units';
import { useVehicle } from '@/features/vehicles/use-vehicles';
import type { AppLanguage } from '@/i18n';
import { formatCalendarDateShort, localCalendarDate } from '@/lib/format';

/** Approved primary icon per record bucket (record rows). */
const BUCKET_ICONS: Partial<
  Record<RecordBucket, 'oil' | 'brakes' | 'tires' | 'partGeneric' | 'workshop'>
> = {
  oil: 'oil',
  brakes: 'brakes',
  tires: 'tires',
  parts: 'partGeneric',
  workshop: 'workshop',
  inspection: 'workshop',
};

/**
 * Approved primary icon per visible category tab — the Aceite tab uses the
 * dedicated oil-drop glyph; the oil-can stays for records and the hero card.
 * Exactly the five approved tabs; legacy buckets get no icon here.
 */
const TAB_ICONS: Partial<
  Record<RecordBucket, 'oilDrop' | 'brakes' | 'tires' | 'partGeneric' | 'workshop'>
> = {
  oil: 'oilDrop',
  brakes: 'brakes',
  tires: 'tires',
  parts: 'partGeneric',
  workshop: 'workshop',
};

/** Documentation rows — each document type has its approved icon. */
const DOC_ICONS = {
  itv: 'itv',
  insurance: 'shield',
  roadTax: 'coins',
} as const;

/**
 * Every maintenance category is a scrollable tab (approved change): a "···
 * Más" overflow made no sense once the row scrolls horizontally.
 */

/**
 * Vehicle detail — informative view, never a form (docs/DESIGN.md §3).
 * All editing lives in the Edit screen reached via the header pencil.
 */
export default function VehicleDetailScreen() {
  const { t, i18n } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const vehicleId = Number(id);
  const { vehicle, isActive, loading, error, actionError, refresh, setActive } =
    useVehicle(vehicleId);
  const {
    config,
    lastOilRecord,
    loading: oilLoading,
    error: oilError,
    refresh: refreshOil,
  } = useOilMaintenance(vehicleId);
  const {
    records,
    loading: recordsLoading,
    error: recordsError,
    refresh: refreshRecords,
  } = useVehicleRecords(vehicleId);
  const [categoryTab, setCategoryTab] = useState<RecordBucket>('oil');
  const language = (i18n.resolvedLanguage ?? i18n.language) as AppLanguage;

  // Category tabs: viewport/content metrics drive the right-edge fade and the
  // "more categories" chevron; per-tab layouts let a selection scroll itself
  // fully into view.
  const tabsRef = useRef<ScrollViewInstance>(null);
  const tabLayouts = useRef(new Map<RecordBucket, { x: number; width: number }>());
  const [tabsViewW, setTabsViewW] = useState(0);
  const [tabsContentW, setTabsContentW] = useState(0);
  const [tabsScrollX, setTabsScrollX] = useState(0);
  const tabsOverflow = tabsContentW > tabsViewW + 4;
  const tabsAtEnd = tabsScrollX + tabsViewW >= tabsContentW - 8;
  const showTabsEdge = tabsOverflow && !tabsAtEnd;
  const showTabsEdgeStart = tabsOverflow && tabsScrollX > 8;

  const selectTab = (category: RecordBucket) => {
    setCategoryTab(category);
    const layout = tabLayouts.current.get(category);
    if (!layout || tabsViewW === 0) return;
    const pad = Spacing.three;
    let target = tabsScrollX;
    if (layout.x < tabsScrollX + pad) {
      target = Math.max(0, layout.x - pad);
    } else if (layout.x + layout.width > tabsScrollX + tabsViewW - pad) {
      target = layout.x + layout.width - tabsViewW + pad;
    }
    if (target !== tabsScrollX) {
      tabsRef.current?.scrollTo({ x: target, animated: true });
    }
  };

  const scrollTabsForward = () => {
    tabsRef.current?.scrollTo({ x: tabsScrollX + tabsViewW * 0.75, animated: true });
  };

  const scrollTabsBackward = () => {
    tabsRef.current?.scrollTo({
      x: Math.max(0, tabsScrollX - tabsViewW * 0.75),
      animated: true,
    });
  };

  const today = localCalendarDate();
  const schedule = vehicle
    ? computeOilSchedule({
        vehicle,
        config,
        lastOilRecord,
        currentOdometerKm: vehicle.odometerKm,
        today,
      })
    : null;

  const openMenu = () => {
    if (!vehicle) return;
    const buttons = [
      {
        text: t(isActive ? 'vehicles.unsetActive' : 'vehicles.setActive'),
        onPress: () => setActive(!isActive),
      },
      {
        text: t('common.edit'),
        onPress: () => router.push(`/vehicle/${vehicle.id}/edit`),
      },
      { text: t('common.cancel'), style: 'cancel' as const },
    ];
    Alert.alert(`${vehicle.make} ${vehicle.model}`, undefined, buttons);
  };

  const headerActions = vehicle ? (
    <>
      <Pressable
        onPress={() => router.push(`/vehicle/${vehicle.id}/edit`)}
        accessibilityRole="button"
        accessibilityLabel={t('common.edit')}
        hitSlop={Spacing.two}
        style={({ pressed }) => [
          styles.headerButton,
          styles.headerEditButton,
          pressed && styles.pressed,
        ]}
      >
        <AppIcon name="edit" size={26} color={MotorColors.onPetroleum} />
      </Pressable>
      <Pressable
        onPress={openMenu}
        accessibilityRole="button"
        accessibilityLabel={t('common.menu')}
        hitSlop={Spacing.two}
        style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
      >
        <DotsIcon direction="vertical" size={20} color={MotorColors.onPetroleum} />
      </Pressable>
    </>
  ) : undefined;

  const subtitle = vehicle
    ? [vehicle.engine || null, t(`vehicles.fuels.${vehicle.fuelType}`), String(vehicle.year)]
        .filter(Boolean)
        .join(' · ')
    : undefined;

  const categoryRecords = filterRecordsByCategory(records, categoryTab);

  return (
    <ThemedView style={styles.container}>
      {/* In-screen petroleum header per docs/DESIGN.md; stack header off. */}
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <ScreenHeader
          onBack={router.back}
          title={vehicle ? `${vehicle.make} ${vehicle.model}` : t('vehicles.vehicle')}
          subtitle={subtitle}
          actions={headerActions}
          leading={
            vehicle ? (
              <View style={styles.headerLeading}>
                <VehicleIcon variant={vehicle.vehicleType} size={56} tone="white" />
                <View style={styles.headerDivider} />
              </View>
            ) : undefined
          }
          trailing={
            isActive ? (
              <View style={styles.headerBadge}>
                <ThemedText type="smallBold" style={styles.headerBadgeText}>
                  {t('vehicles.active').toUpperCase()}
                </ThemedText>
              </View>
            ) : undefined
          }
          subtitleTrailing={
            vehicle ? (
              <View style={styles.headerOdometerRow}>
                <AppIcon name="odometer" size={26} color={MotorColors.onPetroleum} />
                <ThemedText type="smallBold" style={styles.headerOdometer}>
                  {formatDistance(vehicle.odometerKm, vehicle.preferredDistanceUnit, language)}
                </ThemedText>
              </View>
            ) : undefined
          }
        />
        {loading ? (
          <ThemedView style={styles.centered}>
            <ActivityIndicator color={MotorColors.action} size="large" />
            <ThemedText type="small" themeColor="textSecondary">
              {t('states.loading')}
            </ThemedText>
          </ThemedView>
        ) : error || !vehicle ? (
          <ThemedView style={styles.centered}>
            <ThemedText type="smallBold">
              {error ? t('states.errorTitle') : t('vehicles.notFound')}
            </ThemedText>
            {error ? (
              <Pressable
                onPress={refresh}
                accessibilityRole="button"
                style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
              >
                <ThemedText type="smallBold" style={styles.primaryButtonText}>
                  {t('common.retry')}
                </ThemedText>
              </Pressable>
            ) : null}
          </ThemedView>
        ) : (
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            {vehicle.notes ? (
              <View style={styles.card}>
                <ThemedText type="smallBold" style={styles.cardHeading}>
                  {t('vehicles.notes')}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {vehicle.notes}
                </ThemedText>
              </View>
            ) : null}

            <OilScheduleCard
              vehicle={vehicle}
              schedule={schedule}
              loading={oilLoading}
              error={oilError}
              onRetry={refreshOil}
              language={language}
              config={config}
              variant="featured"
              today={today}
              footer={
                isActive ? (
                  <Pressable
                    onPress={() => router.push(`/maintenance/new?vehicleId=${vehicle.id}`)}
                    accessibilityRole="button"
                    accessibilityLabel={t('maintenance.registerChange')}
                    style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
                  >
                    <ThemedText type="smallBold" style={styles.primaryButtonText}>
                      {t('maintenance.registerChange')}
                    </ThemedText>
                  </Pressable>
                ) : undefined
              }
            />

            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <AppIcon name="wrench" size={36} />
                <ThemedText type="default" style={styles.sectionHeading}>
                  {t('maintenance.title')}
                </ThemedText>
              </View>
              <View>
                <ScrollView
                  ref={tabsRef}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.tabs}
                  scrollEventThrottle={16}
                  onLayout={(e) => setTabsViewW(e.nativeEvent.layout.width)}
                  onContentSizeChange={(w) => setTabsContentW(w)}
                  onScroll={(e) => setTabsScrollX(e.nativeEvent.contentOffset.x)}
                >
                  {MAINTENANCE_FILTERS.map((category) => {
                    const selected = category === categoryTab;
                    const tint = selected ? MotorColors.action : MotorColors.textSecondary;
                    return (
                      <Pressable
                        key={category}
                        onPress={() => selectTab(category)}
                        onLayout={(e) =>
                          tabLayouts.current.set(category, {
                            x: e.nativeEvent.layout.x,
                            width: e.nativeEvent.layout.width,
                          })
                        }
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        style={({ pressed }) => [
                          styles.tab,
                          selected && styles.tabSelected,
                          pressed && styles.pressed,
                        ]}
                      >
                        {TAB_ICONS[category] ? (
                          <AppIcon name={TAB_ICONS[category]!} size={26} color={tint} />
                        ) : null}
                        <ThemedText
                          type="smallBold"
                          style={[styles.tabText, selected && styles.tabTextSelected]}
                        >
                          {t(`maintenance.categories.${category}`)}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </ScrollView>
                {showTabsEdgeStart ? (
                  <View style={[styles.tabsEdge, styles.tabsEdgeLeft]} pointerEvents="box-none">
                    <View style={styles.tabsFade} pointerEvents="none">
                      {[1, 0.7, 0.35, 0].map((opacity) => (
                        <View key={opacity} style={[styles.tabsFadeSegment, { opacity }]} />
                      ))}
                    </View>
                    <Pressable
                      onPress={scrollTabsBackward}
                      accessibilityRole="button"
                      accessibilityLabel={t('maintenance.previousCategories')}
                      style={({ pressed }) => [
                        styles.tabsChevron,
                        styles.tabsChevronLeft,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={styles.tabsChevronMirrored}>
                        <ChevronIcon size={22} color={MotorColors.action} />
                      </View>
                    </Pressable>
                  </View>
                ) : null}
                {showTabsEdge ? (
                  <View style={styles.tabsEdge} pointerEvents="box-none">
                    <View style={styles.tabsFade} pointerEvents="none">
                      {[0, 0.35, 0.7, 1].map((opacity) => (
                        <View key={opacity} style={[styles.tabsFadeSegment, { opacity }]} />
                      ))}
                    </View>
                    <Pressable
                      onPress={scrollTabsForward}
                      accessibilityRole="button"
                      accessibilityLabel={t('maintenance.moreCategories')}
                      style={({ pressed }) => [styles.tabsChevron, pressed && styles.pressed]}
                    >
                      <ChevronIcon size={22} color={MotorColors.action} />
                    </Pressable>
                  </View>
                ) : null}
              </View>
              {recordsLoading ? (
                <View style={styles.cardLoading}>
                  <ActivityIndicator color={MotorColors.action} size="small" />
                </View>
              ) : recordsError ? (
                <View style={styles.cardLoading}>
                  <ThemedText type="small" style={styles.errorText}>
                    {t('maintenance.loadError')}
                  </ThemedText>
                  <Pressable
                    onPress={refreshRecords}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
                  >
                    <ThemedText type="smallBold" style={styles.primaryButtonText}>
                      {t('common.retry')}
                    </ThemedText>
                  </Pressable>
                </View>
              ) : categoryRecords.length === 0 ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {t('maintenance.noRecordsInCategory')}
                </ThemedText>
              ) : (
                categoryRecords.map((record) => (
                  <View key={record.id}>
                    <View style={styles.recordRow}>
                      <Pressable
                        onPress={() => router.push(`/maintenance/${record.id}`)}
                        accessibilityRole="button"
                        accessibilityLabel={t('maintenance.openRecord')}
                        style={({ pressed }) => [styles.recordOpen, pressed && styles.pressed]}
                      >
                        <View style={styles.recordIcon}>
                          {BUCKET_ICONS[recordBucket(record)] ? (
                            <AppIcon name={BUCKET_ICONS[recordBucket(record)]!} size={36} />
                          ) : (
                            <AppIcon name="wrench" size={36} />
                          )}
                        </View>
                        <View style={styles.recordTexts}>
                          <ThemedText type="smallBold" numberOfLines={1}>
                            {t(`maintenance.categories.${recordBucket(record)}`)}
                          </ThemedText>
                          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                            {[
                              formatCalendarDateShort(record.performedAt, language),
                              record.oil?.oilType ?? null,
                              record.odometerKm !== null
                                ? formatDistance(
                                    record.odometerKm,
                                    vehicle.preferredDistanceUnit,
                                    language,
                                  )
                                : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </ThemedText>
                        </View>
                      </Pressable>
                    </View>
                    {record.category === 'oil' && oilFilterIncluded(record.oil) ? (
                      <View style={[styles.recordRow, styles.filterRow]}>
                        <View style={styles.recordOpen}>
                          <View style={styles.recordIcon}>
                            <AppIcon name="oilFilter" size={26} />
                          </View>
                          <View style={styles.recordTexts}>
                            <View style={styles.filterLine}>
                              <ThemedText type="smallBold" numberOfLines={1}>
                                {t('maintenance.oilFilter')}
                              </ThemedText>
                              <View style={styles.filterBadge}>
                                <ThemedText
                                  type="smallBold"
                                  style={styles.filterIncludedText}
                                  numberOfLines={1}
                                >
                                  {t('maintenance.filterIncluded')}
                                </ThemedText>
                              </View>
                            </View>
                          </View>
                        </View>
                      </View>
                    ) : null}
                  </View>
                ))
              )}
              <Pressable
                onPress={() => router.push(`/maintenance/vehicle/${vehicle.id}`)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.historyLink, pressed && styles.pressed]}
              >
                <AppIcon name="history" size={24} color={MotorColors.action} />
                <ThemedText type="smallBold" style={styles.historyText}>
                  {t('maintenance.viewHistory')}
                </ThemedText>
                <ChevronIcon size={18} color={MotorColors.action} />
              </Pressable>
            </View>

            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <AppIcon name="document" size={36} />
                <ThemedText type="default" style={styles.sectionHeading}>
                  {t('vehicles.docsTitle')}
                </ThemedText>
              </View>
              {(
                [
                  ['vehicles.itv', 'vehicles.itvHint', 'itv'],
                  ['vehicles.insurance', 'vehicles.insuranceHint', 'insurance'],
                  ['vehicles.roadTax', 'vehicles.roadTaxHint', 'roadTax'],
                ] as const
              ).map(([labelKey, hintKey, glyph]) => (
                <View key={labelKey} style={styles.docRow} accessibilityState={{ disabled: true }}>
                  <AppIcon name={DOC_ICONS[glyph]} size={26} />
                  <View style={styles.recordTexts}>
                    <ThemedText type="smallBold">{t(labelKey)}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {t(hintKey)}
                    </ThemedText>
                  </View>
                  <ComingSoonTag />
                </View>
              ))}
            </View>

            {actionError ? (
              <ThemedText type="small" style={styles.errorText}>
                {t('vehicles.setActiveError')}
              </ThemedText>
            ) : null}
          </ScrollView>
        )}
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
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    backgroundColor: 'transparent',
  },
  content: {
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
  },
  headerLeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    alignSelf: 'stretch',
  },
  headerDivider: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: `${MotorColors.onPetroleum}40`,
  },
  headerButton: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    borderRadius: Radii.medium,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** Pencil sits right next to the ⋮ menu, per the approved mockup. */
  headerEditButton: {
    marginRight: -Spacing.three,
  },
  headerBadge: {
    borderRadius: 999,
    backgroundColor: MotorColors.action,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
  headerBadgeText: {
    color: MotorColors.onPetroleum,
    fontSize: 12,
    letterSpacing: 0.5,
  },
  headerOdometerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  headerOdometer: {
    color: MotorColors.onPetroleum,
    fontSize: 16,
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
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  cardHeading: {
    color: MotorColors.text,
  },
  sectionHeading: {
    color: MotorColors.text,
    fontSize: 20,
    fontWeight: '700',
  },
  cardLoading: {
    gap: Spacing.two,
  },
  tabs: {
    flexDirection: 'row',
    gap: Spacing.one,
    marginTop: -Spacing.two,
    paddingBottom: Spacing.half,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    borderRadius: Radii.medium,
    paddingHorizontal: 6,
    paddingVertical: Spacing.two,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabSelected: {
    borderBottomColor: MotorColors.action,
  },
  tabText: {
    color: MotorColors.textSecondary,
    fontSize: 13,
  },
  tabTextSelected: {
    color: MotorColors.action,
  },
  /** Right-edge overlay: surface-colour fade segments + "more tabs" chevron. */
  tabsEdge: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: 64,
    flexDirection: 'row',
    alignItems: 'center',
  },
  tabsEdgeLeft: {
    left: 0,
    right: undefined,
  },
  tabsFade: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
  },
  tabsFadeSegment: {
    flex: 1,
    backgroundColor: MotorColors.surface,
  },
  tabsChevron: {
    position: 'absolute',
    right: 0,
    width: MinTouchTarget,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: Spacing.one,
  },
  tabsChevronLeft: {
    left: 0,
    right: undefined,
  },
  tabsChevronMirrored: {
    transform: [{ scaleX: -1 }],
  },
  recordRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.three,
    paddingVertical: Spacing.one,
    marginLeft: Spacing.three,
  },
  /** Companion row sits slightly nested under its parent oil record. */
  filterRow: {
    marginLeft: Spacing.three + Spacing.two,
  },
  /** "Filtro de aceite" label + pale-green "included" badge on one line. */
  filterLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  filterBadge: {
    backgroundColor: '#DFF1EC',
    borderRadius: Radii.small,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    flexShrink: 1,
  },
  /** Teal "included" state for the oil-filter companion row. */
  filterIncludedText: {
    color: MotorColors.action,
    fontSize: 12,
  },
  recordOpen: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.three,
  },
  /** Aligns the icon's centre with the record title's first text line. */
  recordIcon: {
    height: 20,
    width: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordTexts: {
    flex: 1,
    gap: 2,
  },
  historyLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: MinTouchTarget,
    marginTop: -Spacing.two,
    marginLeft: Spacing.three,
  },
  historyText: {
    color: MotorColors.action,
    fontSize: 15,
  },
  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.one,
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
  errorText: {
    color: MotorColors.error,
    textAlign: 'center',
  },
});
