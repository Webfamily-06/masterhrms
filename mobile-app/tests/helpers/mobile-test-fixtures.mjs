export const TEST_MOBILE_TENANT = {
  id: 'tenant-cb5-mobile-alpha',
  slug: 'cb5-alpha',
  name: 'CB5 Mobile Test Org',
  timezone: 'Asia/Kolkata',
};

export const TEST_EMPLOYEE_USER = {
  id: 'mob-emp-1',
  email: 'ananya.mobile@cb5-alpha.example',
  full_name: 'Ananya Iyer',
  tenant_id: TEST_MOBILE_TENANT.id,
  tenant: TEST_MOBILE_TENANT,
  roles: ['employee'],
  permissions: ['ess.view', 'ess.attendance.view', 'ess.leave.apply'],
  locale: 'en',
};

export const TEST_HR_USER = {
  id: 'mob-hr-1',
  email: 'priya.hr@cb5-alpha.example',
  full_name: 'Priya Krishnan',
  tenant_id: TEST_MOBILE_TENANT.id,
  tenant: TEST_MOBILE_TENANT,
  roles: ['hr_admin', 'tenant_admin'],
  permissions: ['hrm.employees.view', 'hrm.attendance.view', 'hrm.leave.approve'],
  locale: 'ta',
};

export const TEST_SUPER_ADMIN_USER = {
  id: 'mob-super-1',
  email: 'super@masterhrms.example',
  full_name: 'Platform Super Admin',
  roles: ['super_admin'],
  permissions: ['platform.super'],
};

export const SUPPORTED_SIX_LANGUAGES = ['en', 'ta', 'hi', 'ml', 'te', 'kn'];
