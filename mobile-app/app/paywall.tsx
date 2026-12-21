import * as WebBrowser from 'expo-web-browser';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppSymbol, type AppSymbolName } from '../components/ui/app-symbol';
import { AppText } from '../components/ui/app-text';
import { useAppTheme } from '../hooks/use-app-theme';
import { impactLight, impactMedium, notifyError, notifySuccess } from '../utils/haptics';
import { getApiBaseUrl, getWebAppBaseUrl } from '../services/env';
import { hrmsApi } from '../services/hrms-api';
import { useAppStore } from '../store/app-store';
import {
  formatShortCalendarDate,
  getSavedTrialReminder,
  getTrialMilestones,
  restoreWorkspaceSubscription,
  scheduleTrialDay5Reminder,
  type ScheduledTrialReminder,
} from '../services/trial-reminder';
import { FontFamily, Radius } from '../theme/tokens';

// Von Restorff single accent CTA button with WCAG AA >= 4.5:1 white text contrast (6.29:1)
const PAYWALL_CTA_ACCENT = '#4F46E5';
const PAYWALL_CTA_TEXT = '#FFFFFF';

type BillingInterval = 'yearly' | 'monthly';

interface PaywallPricing {
  planId: string;
  planName: string;
  currency: 'INR' | 'USD';
  monthlyPrice: number;
  yearlyPrice: number;
  trialDays: number;
}

const DEFAULT_PRICING: PaywallPricing = {
  planId: 'growth',
  planName: 'Growth Enterprise',
  currency: 'INR',
  monthlyPrice: 399,
  yearlyPrice: 3799,
  trialDays: 3,
};

const PAID_FEATURES: { icon: AppSymbolName; title: string; detail: string }[] = [
  {
    icon: 'calendar',
    title: 'Unlimited Payroll & Shift Automations',
    detail: 'Auto-run monthly pay cycles, rosters, and statutory filings',
  },
  {
    icon: 'arrow.clockwise',
    title: 'Biometric & Real-Time Device Sync',
    detail: 'Live punch sync across offices, ZKTeco/eSSL hardware & mobile',
  },
  {
    icon: 'shield.checkmark',
    title: 'Multi-Branch RBAC & Cloud Audit Vault',
    detail: 'Granular role approvals, 2FA controls & encrypted records',
  },
];

function computeSavingPct(monthly: number, yearly: number): number {
  const annualized = monthly * 12;
  if (annualized <= 0 || yearly >= annualized) return 0;
  return Math.round(((annualized - yearly) / annualized) * 100);
}

interface ActiveSubscriptionInfo {
  planName: string;
  status: string;
  trialDaysRemaining?: number | null;
}

export default function PaywallScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const token = useAppStore((s) => s.token);

  const [plans, setPlans] = useState<PaywallPricing[]>([DEFAULT_PRICING]);
  const [selectedPlanId, setSelectedPlanId] = useState<string>(DEFAULT_PRICING.planId);
  const [selectedPlan, setSelectedPlan] = useState<BillingInterval>('yearly');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [savedReminder, setSavedReminder] = useState<ScheduledTrialReminder | null>(null);
  const [activeSub, setActiveSub] = useState<ActiveSubscriptionInfo | null>(null);
  const [statusNotice, setStatusNotice] = useState<{
    tone: 'info' | 'success' | 'danger';
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;

    void getSavedTrialReminder().then((existing) => {
      if (active && existing) {
        setSavedReminder(existing);
      }
    });

    const controller = new AbortController();
    const applyPlanPayload = (data: Record<string, unknown> | null) => {
      if (!active || !data) return;

      const sub = data.subscription as Record<string, unknown> | null | undefined;
      if (sub && typeof sub.status === 'string') {
        setActiveSub({
          planName: typeof sub.planName === 'string' ? sub.planName : DEFAULT_PRICING.planName,
          status: sub.status,
          trialDaysRemaining:
            typeof sub.trialDaysRemaining === 'number' ? sub.trialDaysRemaining : null,
        });
      }

      if (!Array.isArray(data.plans) || data.plans.length === 0) return;
      const curr = data.currency === 'USD' ? 'USD' : 'INR';
      const parsed: PaywallPricing[] = data.plans.slice(0, 3).map((p: Record<string, unknown>, idx: number) => {
        const pricingMap = p.pricing as Record<string, { price?: number }> | undefined;
        const m = Number(pricingMap?.['1_month']?.price ?? DEFAULT_PRICING.monthlyPrice);
        const y = Number(pricingMap?.['1_year']?.price ?? DEFAULT_PRICING.yearlyPrice);
        const tDays = Number(p.trialDays ?? 3);
        return {
          planId: typeof p.id === 'string' ? p.id : `plan-${idx}`,
          planName: typeof p.name === 'string' ? p.name : `Plan ${idx + 1}`,
          currency: curr,
          monthlyPrice: m > 0 ? m : DEFAULT_PRICING.monthlyPrice,
          yearlyPrice: y > 0 ? y : DEFAULT_PRICING.yearlyPrice,
          trialDays: Number.isFinite(tDays) && tDays > 0 ? tDays : 3,
        };
      });
      setPlans(parsed);
      const popular =
        (data.plans as Record<string, unknown>[]).find((p) => Boolean(p?.isPopular)) ||
        (data.plans as Record<string, unknown>[]).find((p) => p?.id === 'growth') ||
        (data.plans as Record<string, unknown>[])[1] ||
        (data.plans as Record<string, unknown>[])[0];
      if (popular && typeof popular.id === 'string') {
        setSelectedPlanId(popular.id);
      } else if (parsed[0]) {
        setSelectedPlanId(parsed[0].planId);
      }
    };

    if (token) {
      hrmsApi
        .getBillingPlans()
        .then(applyPlanPayload)
        .catch(() => {
          const baseUrl = getApiBaseUrl();
          return fetch(`${baseUrl}/api/billing/public-plans`, { signal: controller.signal })
            .then((res) => (res.ok ? res.json() : null))
            .then(applyPlanPayload)
            .catch(() => {});
        });
    } else {
      const baseUrl = getApiBaseUrl();
      fetch(`${baseUrl}/api/billing/public-plans`, { signal: controller.signal })
        .then((res) => (res.ok ? res.json() : null))
        .then(applyPlanPayload)
        .catch(() => {});
    }

    return () => {
      active = false;
      controller.abort();
    };
  }, [token]);

  const pricing = useMemo(
    () => plans.find((p) => p.planId === selectedPlanId) || plans[0] || DEFAULT_PRICING,
    [plans, selectedPlanId]
  );

  const symbol = pricing.currency === 'USD' ? '$' : '₹';
  const yearlySavingPct = computeSavingPct(pricing.monthlyPrice, pricing.yearlyPrice);
  const perMonthOnYearly = Math.round(pricing.yearlyPrice / 12);
  const yearlyFormatted = `${symbol}${pricing.yearlyPrice.toLocaleString()}/year`;
  const monthlyFormatted = `${symbol}${pricing.monthlyPrice.toLocaleString()}/month`;

  const milestones = useMemo(() => {
    const { reminderDate, chargeDate, reminderDay, chargeDay } = getTrialMilestones(
      new Date(),
      pricing.trialDays
    );
    return {
      reminderDay,
      chargeDay,
      dayReminderLabel: formatShortCalendarDate(reminderDate),
      dayChargeLabel: formatShortCalendarDate(chargeDate),
    };
  }, [pricing.trialDays]);

  const handleClose = () => {
    impactLight();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/home');
    }
  };

  const handleSelectPlan = (interval: BillingInterval) => {
    impactLight();
    setSelectedPlan(interval);
    setStatusNotice(null);
  };

  const openBillingPortal = async () => {
    const portalUrl = `${getWebAppBaseUrl()}/subscription`;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(portalUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    await WebBrowser.openBrowserAsync(portalUrl);
  };

  const handlePrimaryAction = async () => {
    impactMedium();
    setIsSubmitting(true);
    setStatusNotice(null);

    try {
      if (!token) {
        setStatusNotice({
          tone: 'info',
          text: 'Sign in with a workspace administrator account to manage plans or activate a trial.',
        });
        router.push('/auth/login');
        return;
      }

      if (selectedPlan === 'yearly') {
        const res = await hrmsApi.activateBillingTrial(pricing.planId);
        const sub = (res?.subscription as Record<string, unknown> | undefined) || {};
        setActiveSub({
          planName: pricing.planName,
          status: typeof sub.status === 'string' ? sub.status : 'trialing',
          trialDaysRemaining: null,
        });
        const record = await scheduleTrialDay5Reminder({
          planId: pricing.planId,
          planName: pricing.planName,
          yearlyPriceLabel: yearlyFormatted,
          trialDays: pricing.trialDays,
        });
        setSavedReminder(record);
        notifySuccess();
        const reminderDayText = formatShortCalendarDate(new Date(record.reminderDateIso));
        const chargeDayText = formatShortCalendarDate(new Date(record.chargeDateIso));
        const serverMsg =
          typeof res?.message === 'string' && res.message.trim()
            ? res.message.trim()
            : `${pricing.trialDays}-day free trial active for ${pricing.planName}.`;
        setStatusNotice({
          tone: 'success',
          text: `${serverMsg} Reminder set for ${reminderDayText}; billing starts ${chargeDayText}.`,
        });
      } else {
        await openBillingPortal();
        setStatusNotice({
          tone: 'info',
          text: `Opened your organization billing portal to complete ${monthlyFormatted} checkout.`,
        });
      }
    } catch (err: unknown) {
      notifyError();
      const message =
        err instanceof Error && err.message.trim()
          ? err.message.trim()
          : 'Unable to process subscription request right now. Manage billing in the web portal.';
      setStatusNotice({ tone: 'danger', text: message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRestorePurchases = async () => {
    impactLight();
    setIsRestoring(true);
    setStatusNotice(null);
    try {
      const result = await restoreWorkspaceSubscription();
      if (result.found) {
        notifySuccess();
        setActiveSub({
          planName: result.planName || pricing.planName,
          status: result.status || 'ACTIVE',
        });
        setStatusNotice({ tone: 'success', text: result.message });
      } else {
        setStatusNotice({ tone: 'info', text: result.message });
      }
    } finally {
      setIsRestoring(false);
    }
  };

  const openLegalUrl = (path: 'terms-of-service' | 'privacy-policy') => {
    impactLight();
    const url = `https://www.masterhrms.com/legal/${path}`;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    void WebBrowser.openBrowserAsync(url);
  };

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.bgCanvas }]}
      edges={['top', 'bottom']}
    >
      {/* Top Close Header */}
      <View style={styles.topBar}>
        <View style={styles.topBarSpacer} />
        <Pressable
          testID="paywall-close-btn"
          accessibilityRole="button"
          accessibilityLabel="Close paywall"
          onPress={handleClose}
          hitSlop={10}
          style={({ pressed }) => [
            styles.closeButton,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.border,
              opacity: pressed ? 0.72 : 1,
            },
          ]}
        >
          <AppSymbol name="xmark" size={18} color={theme.textPrimary} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.container}>
          {/* Group 1: Clear Value Header */}
          <View style={styles.headerBlock}>
            <AppText variant="cardTitle" color={theme.textPrimary} style={styles.heroTitle}>
              Unlock {pricing.planName}
            </AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              Run automated payroll, biometrics, and branch governance without limits.
            </AppText>
          </View>

          {plans.length > 1 ? (
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {plans.map((p) => {
                const active = p.planId === pricing.planId;
                return (
                  <Pressable
                    key={p.planId}
                    onPress={() => {
                      impactLight();
                      setSelectedPlanId(p.planId);
                      setStatusNotice(null);
                    }}
                    style={{
                      minHeight: 44,
                      paddingHorizontal: 14,
                      borderRadius: 12,
                      borderWidth: active ? 2 : 1,
                      borderColor: active ? theme.textPrimary : theme.border,
                      backgroundColor: theme.bgSurface,
                      justifyContent: 'center',
                    }}
                  >
                    <AppText variant="captionSemiBold" color={theme.textPrimary}>
                      {p.planName}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {/* Group 2: Exactly 3 Paid Features with SF Symbols */}
          <View
            style={[
              styles.featureGroup,
              { backgroundColor: theme.bgSurface, borderColor: theme.border },
            ]}
          >
            {PAID_FEATURES.map((feat, idx) => (
              <View
                key={feat.title}
                style={[
                  styles.featureRow,
                  idx < PAID_FEATURES.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: theme.border,
                  },
                ]}
              >
                <View style={[styles.featureIconBox, { backgroundColor: theme.bgSurfaceAlt }]}>
                  <AppSymbol name={feat.icon} size={18} color={theme.textPrimary} />
                </View>
                <View style={styles.featureCopy}>
                  <AppText variant="bodySemiBold" color={theme.textPrimary}>
                    {feat.title}
                  </AppText>
                  <AppText variant="caption" color={theme.textSecondary}>
                    {feat.detail}
                  </AppText>
                </View>
              </View>
            ))}
          </View>

          {/* Group 3: Two Plans Only (Yearly & Monthly), One Saving Badge */}
          <View style={styles.planStack}>
            {/* Yearly Plan Card */}
            <Pressable
              testID="paywall-plan-yearly"
              accessibilityRole="radio"
              accessibilityState={{ selected: selectedPlan === 'yearly' }}
              onPress={() => handleSelectPlan('yearly')}
              style={[
                styles.planCard,
                {
                  backgroundColor: theme.bgSurface,
                  borderColor: selectedPlan === 'yearly' ? theme.textPrimary : theme.border,
                  borderWidth: selectedPlan === 'yearly' ? 2 : 1,
                },
              ]}
            >
              <View style={styles.planHeaderRow}>
                <View style={styles.planTitleRow}>
                  <AppText variant="cardTitle" color={theme.textPrimary}>
                    Yearly
                  </AppText>
                  {yearlySavingPct > 0 ? (
                    <View
                      testID="paywall-save-badge"
                      style={[styles.saveBadge, { backgroundColor: theme.bgSurfaceAlt }]}
                    >
                      <AppText variant="micro" color={theme.textPrimary}>
                        {`Save ${yearlySavingPct}%`}
                      </AppText>
                    </View>
                  ) : null}
                </View>
                <View
                  style={[
                    styles.radioDot,
                    {
                      borderColor:
                        selectedPlan === 'yearly' ? theme.textPrimary : theme.border,
                      backgroundColor:
                        selectedPlan === 'yearly' ? theme.textPrimary : 'transparent',
                    },
                  ]}
                >
                  {selectedPlan === 'yearly' ? (
                    <AppSymbol name="checkmark" size={12} color={theme.bgSurface} />
                  ) : null}
                </View>
              </View>

              <View style={styles.priceBlock}>
                <AppText variant="h1" color={theme.textPrimary} style={styles.billedPrice}>
                  {yearlyFormatted}
                </AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  {`${symbol}${perMonthOnYearly.toLocaleString()}/month · Includes ${pricing.trialDays}-day free trial`}
                </AppText>
              </View>
            </Pressable>

            {/* Monthly Plan Card */}
            <Pressable
              testID="paywall-plan-monthly"
              accessibilityRole="radio"
              accessibilityState={{ selected: selectedPlan === 'monthly' }}
              onPress={() => handleSelectPlan('monthly')}
              style={[
                styles.planCard,
                {
                  backgroundColor: theme.bgSurface,
                  borderColor: selectedPlan === 'monthly' ? theme.textPrimary : theme.border,
                  borderWidth: selectedPlan === 'monthly' ? 2 : 1,
                },
              ]}
            >
              <View style={styles.planHeaderRow}>
                <AppText variant="cardTitle" color={theme.textPrimary}>
                  Monthly
                </AppText>
                <View
                  style={[
                    styles.radioDot,
                    {
                      borderColor:
                        selectedPlan === 'monthly' ? theme.textPrimary : theme.border,
                      backgroundColor:
                        selectedPlan === 'monthly' ? theme.textPrimary : 'transparent',
                    },
                  ]}
                >
                  {selectedPlan === 'monthly' ? (
                    <AppSymbol name="checkmark" size={12} color={theme.bgSurface} />
                  ) : null}
                </View>
              </View>

              <View style={styles.priceBlock}>
                <AppText variant="h1" color={theme.textPrimary} style={styles.billedPrice}>
                  {monthlyFormatted}
                </AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  Billed every month · Managed via workspace billing portal
                </AppText>
              </View>
            </Pressable>
          </View>

          {/* Group 4: Trial Timeline on Yearly */}
          {selectedPlan === 'yearly' ? (
            <View
              testID="paywall-trial-timeline"
              style={[
                styles.timelineCard,
                { backgroundColor: theme.bgSurface, borderColor: theme.border },
              ]}
            >
              <AppText variant="bodySemiBold" color={theme.textPrimary}>
                How your {pricing.trialDays}-day free trial works
              </AppText>

              <View style={styles.timelineList}>
                {/* Step 1: Today */}
                <View style={styles.timelineItem}>
                  <View style={styles.timelineRail}>
                    <View style={[styles.timelineIcon, { backgroundColor: theme.textPrimary }]}>
                      <AppSymbol name="checkmark" size={12} color={theme.bgSurface} />
                    </View>
                    <View style={[styles.timelineLine, { backgroundColor: theme.border }]} />
                  </View>
                  <View style={styles.timelineCopy}>
                    <AppText variant="bodySemiBold" color={theme.textPrimary}>
                      Today
                    </AppText>
                    <AppText variant="caption" color={theme.textSecondary}>
                      {`Full access unlocked immediately. ${symbol}0 charged today.`}
                    </AppText>
                  </View>
                </View>

                {/* Step 2: Trial Reminder */}
                <View style={styles.timelineItem}>
                  <View style={styles.timelineRail}>
                    <View style={[styles.timelineIcon, { backgroundColor: theme.bgSurfaceAlt }]}>
                      <AppSymbol name="bell" size={12} color={theme.textPrimary} />
                    </View>
                    <View style={[styles.timelineLine, { backgroundColor: theme.border }]} />
                  </View>
                  <View style={styles.timelineCopy}>
                    <AppText variant="bodySemiBold" color={theme.textPrimary}>
                      {`Day ${milestones.reminderDay} · ${milestones.dayReminderLabel}`}
                    </AppText>
                    <AppText variant="caption" color={theme.textSecondary}>
                      We send you a reminder notification before your trial ends.
                    </AppText>
                  </View>
                </View>

                {/* Step 3: Trial End First Charge */}
                <View style={styles.timelineItem}>
                  <View style={styles.timelineRail}>
                    <View style={[styles.timelineIcon, { backgroundColor: theme.bgSurfaceAlt }]}>
                      <AppSymbol name="creditcard" size={12} color={theme.textSecondary} />
                    </View>
                  </View>
                  <View style={styles.timelineCopyLast}>
                    <AppText variant="bodySemiBold" color={theme.textPrimary}>
                      {`Day ${milestones.chargeDay} · ${milestones.dayChargeLabel}`}
                    </AppText>
                    <AppText variant="caption" color={theme.textSecondary}>
                      {`First charge of ${yearlyFormatted} begins unless cancelled earlier.`}
                    </AppText>
                  </View>
                </View>
              </View>
            </View>
          ) : null}

          {/* Current Workspace Subscription Banner */}
          {activeSub ? (
            <View
              style={[
                styles.statusBox,
                { backgroundColor: theme.bgSuccessSoft, borderColor: theme.success },
              ]}
            >
              <AppSymbol name="checkmark.circle" size={16} color={theme.success} />
              <AppText variant="captionSemiBold" color={theme.success} style={styles.statusText}>
                {`Current workspace plan: ${activeSub.planName} (${activeSub.status.toUpperCase()})${typeof activeSub.trialDaysRemaining === 'number' && activeSub.trialDaysRemaining > 0 ? ` · ${activeSub.trialDaysRemaining}d remaining` : ''}`}
              </AppText>
            </View>
          ) : null}

          {/* Inline Billing / Trial Feedback */}
          {statusNotice || (activeSub?.status?.toLowerCase() === 'trialing' && savedReminder) ? (
            <View
              testID="paywall-trial-status"
              style={[
                styles.statusBox,
                statusNotice?.tone === 'danger'
                  ? { backgroundColor: theme.bgDangerSoft, borderColor: theme.danger }
                  : statusNotice?.tone === 'success'
                    ? { backgroundColor: theme.bgSuccessSoft, borderColor: theme.success }
                    : { backgroundColor: theme.bgBrandSoft, borderColor: theme.brandPrimary },
              ]}
            >
              <AppSymbol
                name={statusNotice?.tone === 'danger' ? 'exclamationmark.triangle' : 'bell.badge'}
                size={16}
                color={
                  statusNotice?.tone === 'danger'
                    ? theme.danger
                    : statusNotice?.tone === 'success'
                      ? theme.success
                      : theme.brandPrimary
                }
              />
              <AppText
                variant="caption"
                color={statusNotice?.tone === 'danger' ? theme.danger : theme.textPrimary}
                style={styles.statusText}
              >
                {statusNotice?.text ||
                  `Reminder scheduled for ${formatShortCalendarDate(new Date(savedReminder!.reminderDateIso))} · Charge ${savedReminder!.yearlyPriceLabel} on ${formatShortCalendarDate(new Date(savedReminder!.chargeDateIso))}.`}
              </AppText>
            </View>
          ) : null}

          {/* Primary Flat CTA — ONLY element in the saturated indigo accent (Von Restorff + Squint Test) */}
          <View style={styles.ctaGroup}>
            <Pressable
              testID="paywall-primary-cta"
              accessibilityRole="button"
              disabled={isSubmitting}
              onPress={() => void handlePrimaryAction()}
              style={({ pressed }) => [
                styles.ctaButton,
                {
                  backgroundColor: PAYWALL_CTA_ACCENT,
                  opacity: isSubmitting || pressed ? 0.88 : 1,
                },
              ]}
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color={PAYWALL_CTA_TEXT} />
              ) : (
                <AppText variant="bodySemiBold" color={PAYWALL_CTA_TEXT}>
                  {selectedPlan === 'yearly' ? 'Activate Workspace Trial' : 'Open Billing Portal'}
                </AppText>
              )}
            </Pressable>

            <AppText variant="caption" color={theme.textSecondary} style={styles.reassuranceLine}>
              {selectedPlan === 'yearly'
                ? `No charge today · Reminder on ${milestones.dayReminderLabel} · Cancel anytime`
                : 'Billed monthly · Switch or cancel anytime'}
            </AppText>
          </View>

          {/* Bottom Legal & Restore Links */}
          <View style={styles.footerLinks}>
            <Pressable
              testID="paywall-restore-btn"
              accessibilityRole="button"
              disabled={isRestoring}
              onPress={() => void handleRestorePurchases()}
              hitSlop={8}
            >
              <AppText variant="caption" color={theme.textSecondary}>
                {isRestoring ? 'Restoring...' : 'Restore Purchases'}
              </AppText>
            </Pressable>

            <AppText variant="caption" color={theme.textMuted}>
              ·
            </AppText>

            <Pressable
              accessibilityRole="link"
              onPress={() => openLegalUrl('terms-of-service')}
              hitSlop={8}
            >
              <AppText variant="caption" color={theme.textSecondary}>
                Terms of Use
              </AppText>
            </Pressable>

            <AppText variant="caption" color={theme.textMuted}>
              ·
            </AppText>

            <Pressable
              accessibilityRole="link"
              onPress={() => openLegalUrl('privacy-policy')}
              hitSlop={8}
            >
              <AppText variant="caption" color={theme.textSecondary}>
                Privacy Policy
              </AppText>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 2,
  },
  topBarSpacer: {
    width: 34,
    height: 34,
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 16,
  },
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    gap: 12,
  },
  headerBlock: {
    gap: 4,
    marginBottom: 2,
  },
  heroTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 27,
    lineHeight: 33,
    letterSpacing: -0.5,
  },
  featureGroup: {
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  featureIconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureCopy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  planStack: {
    gap: 8,
  },
  planCard: {
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    padding: 10,
    gap: 3,
  },
  planHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  planTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  saveBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  radioDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  priceBlock: {
    gap: 1,
  },
  billedPrice: {
    fontSize: 23,
    lineHeight: 28,
    fontVariant: ['tabular-nums'],
  },
  timelineCard: {
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  timelineList: {
    gap: 0,
  },
  timelineItem: {
    flexDirection: 'row',
    gap: 10,
  },
  timelineRail: {
    alignItems: 'center',
    width: 22,
  },
  timelineIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineLine: {
    width: 2,
    flex: 1,
    minHeight: 10,
    marginVertical: 2,
  },
  timelineCopy: {
    flex: 1,
    minWidth: 0,
    paddingBottom: 8,
    gap: 1,
  },
  timelineCopyLast: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  statusBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  statusText: {
    flex: 1,
    minWidth: 0,
  },
  ctaGroup: {
    gap: 6,
    marginTop: 4,
  },
  ctaButton: {
    height: 52,
    borderRadius: 14,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reassuranceLine: {
    textAlign: 'center',
  },
  footerLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 10,
    paddingTop: 4,
  },
});
