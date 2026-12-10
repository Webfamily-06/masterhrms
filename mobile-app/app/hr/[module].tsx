import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import {
  HrApprovalsPanel,
  HrAttendancePanel,
  HrEmployeesPanel,
  HrLeavePanel,
  HrPayrollPanel,
} from '@/components/hr/operations-panels';
import {
  HrAssetsPanel,
  HrCompliancePanel,
  HrDocumentsPanel,
  HrLifecyclePanel,
  HrOrganizationPanel,
  HrPerformancePanel,
  HrRecruitmentPanel,
  HrReportsPanel,
  HrTrainingPanel,
} from '@/components/hr/talent-org-panels';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { EmptyState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAppStore } from '@/store/app-store';
import { canAccessHrModule, type HrMobileModuleKey } from '@/utils/permissions';
import { isHrUser } from '@/utils/roles';

const HR_TITLES: Record<string, string> = {
  approvals: 'HR Approvals Hub',
  employees: 'Employee Directory',
  attendance: 'HR Attendance & Shifts',
  leave: 'HR Leave Management',
  payroll: 'HR Payroll & EWA',
  recruitment: 'Recruitment & ATS',
  performance: 'Performance & Appraisals',
  training: 'Training & LMS',
  lifecycle: 'Lifecycle & Exits',
  assets: 'HR Assets & Requests',
  documents: 'Documents & Contracts',
  organization: 'Organization & News',
  compliance: 'POSH & Compliance',
  reports: 'Workforce Analytics',
};

export default function HrModuleScreen() {
  const theme = useAppTheme();
  const user = useAppStore((s) => s.user);
  const { module } = useLocalSearchParams<{ module: string }>();
  const key = String(module || 'approvals');
  const title = HR_TITLES[key] || 'HR Management';

  const moduleAllowed =
    isHrUser(user) &&
    (key === 'approvals' || canAccessHrModule(user, key as HrMobileModuleKey));

  if (!moduleAllowed) {
    return (
      <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
        <Stack.Screen options={{ title }} />
        <View style={styles.scroll}>
          <EmptyState
            illustration="permissions"
            title="Access Restricted"
            message="You do not have the required HR permission or tenant add-on enabled for this module."
          />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title }} />
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
      >
        {key === 'approvals' ? <HrApprovalsPanel /> : null}
        {key === 'employees' ? <HrEmployeesPanel /> : null}
        {key === 'attendance' ? <HrAttendancePanel /> : null}
        {key === 'leave' ? <HrLeavePanel /> : null}
        {key === 'payroll' ? <HrPayrollPanel /> : null}
        {key === 'recruitment' ? <HrRecruitmentPanel /> : null}
        {key === 'performance' ? <HrPerformancePanel /> : null}
        {key === 'training' ? <HrTrainingPanel /> : null}
        {key === 'lifecycle' ? <HrLifecyclePanel /> : null}
        {key === 'assets' ? <HrAssetsPanel /> : null}
        {key === 'documents' ? <HrDocumentsPanel /> : null}
        {key === 'organization' ? <HrOrganizationPanel /> : null}
        {key === 'compliance' ? <HrCompliancePanel /> : null}
        {key === 'reports' ? <HrReportsPanel /> : null}
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 32, gap: 12 },
});
