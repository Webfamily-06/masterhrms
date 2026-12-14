/* global __dirname */
const fs = require('fs');
const path = require('path');
const {
  IOSConfig,
  createRunOncePlugin,
  withAndroidManifest,
  withInfoPlist,
  withXcodeProject,
} = require('expo/config-plugins');

const PLUGIN_NAME = 'masterhrms-dynamic-island-live-activity';
const PLUGIN_VERSION = '1.0.0';
const WIDGET_TARGET_NAME = 'MasterHrmsLiveActivityExtension';
const SOURCE_DIR = path.join(__dirname, 'ios-live-activity');

function copyTemplateFile(srcName, destPath) {
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.copyFileSync(path.join(SOURCE_DIR, srcName), destPath);
}

const withLiveActivityInfoPlist = (config) =>
  withInfoPlist(config, (mod) => {
    mod.modResults.NSSupportsLiveActivities = true;
    mod.modResults.NSSupportsLiveActivitiesFrequentUpdates = true;
    return mod;
  });

const withLiveAlertsAndroidManifest = (config) =>
  withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    if (!manifest['uses-permission']) {
      manifest['uses-permission'] = [];
    }
    const perm = 'android.permission.POST_PROMOTED_NOTIFICATIONS';
    const hasPerm = manifest['uses-permission'].some(
      (item) => item?.$?.['android:name'] === perm
    );
    if (!hasPerm) {
      manifest['uses-permission'].push({ $: { 'android:name': perm } });
    }

    const app = manifest.application?.[0];
    if (app) {
      app.activity = app.activity || [];
      const hasBubbleActivity = app.activity.some(
        (act) => act?.$?.['android:name'] === '.ChatBubbleActivity'
      );
      if (!hasBubbleActivity) {
        app.activity.push({
          $: {
            'android:name': '.ChatBubbleActivity',
            'android:exported': 'false',
            'android:allowEmbedded': 'true',
            'android:resizeableActivity': 'true',
            'android:documentLaunchMode': 'always',
            'android:theme': '@android:style/Theme.DeviceDefault.Light.NoActionBar',
          },
        });
      }

      app.receiver = app.receiver || [];
      const hasReceiver = app.receiver.some(
        (rec) => rec?.$?.['android:name'] === '.NotificationActionReceiver'
      );
      if (!hasReceiver) {
        app.receiver.push({
          $: {
            'android:name': '.NotificationActionReceiver',
            'android:exported': 'false',
          },
        });
      }
    }
    return mod;
  });

const withLiveActivityXcodeTarget = (config) =>
  withXcodeProject(config, (mod) => {
    const project = mod.modResults;
    const platformRoot = mod.modRequest.platformProjectRoot;
    const projectName = IOSConfig.XcodeUtils.getProjectName(mod.modRequest.projectRoot);
    const appDir = path.join(platformRoot, projectName);
    const widgetDir = path.join(platformRoot, WIDGET_TARGET_NAME);

    // 1. Copy native ActivityKit Swift + Obj-C bridge into main app target
    const mainFiles = [
      'MasterHrmsActivityAttributes.swift',
      'MasterHrmsLiveActivityModule.swift',
      'MasterHrmsLiveActivityBridge.m',
    ];
    for (const fileName of mainFiles) {
      copyTemplateFile(fileName, path.join(appDir, fileName));
      IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
        filepath: `${projectName}/${fileName}`,
        groupName: projectName,
        project,
      });
    }

    // Ensure Swift version is set cleanly on existing app configurations
    const mainTarget = IOSConfig.XcodeUtils.getApplicationNativeTarget({ project, platformRoot });
    if (mainTarget) {
      const configs = project.pbxXCBuildConfigurationSection();
      const targetConfigList =
        project.pbxXCConfigurationList()[mainTarget.target.buildConfigurationList];
      for (const ref of targetConfigList?.buildConfigurations || []) {
        const cfg = configs[ref.value];
        if (cfg && cfg.buildSettings && !cfg.buildSettings.SWIFT_VERSION) {
          cfg.buildSettings.SWIFT_VERSION = '"5.0"';
        }
      }
    }

    // 2. Copy WidgetKit Extension source files
    const widgetSources = [
      'MasterHrmsActivityAttributes.swift',
      'MasterHrmsLiveActivityWidget.swift',
      'MasterHrmsWidgetBundle.swift',
    ];
    for (const fileName of widgetSources) {
      copyTemplateFile(fileName, path.join(widgetDir, fileName));
    }
    copyTemplateFile('WidgetInfo.plist', path.join(widgetDir, 'Info.plist'));

    // 3. Create WidgetExtension PBX target idempotently if missing
    const existingWidget = project.pbxTargetByName(WIDGET_TARGET_NAME);
    if (!existingWidget) {
      const appBundleId = mod.ios?.bundleIdentifier || 'com.masterhrms.app';
      const widgetBundleId = `${appBundleId}.LiveActivity`;

      const target = project.addTarget(
        WIDGET_TARGET_NAME,
        'app_extension',
        WIDGET_TARGET_NAME,
        widgetBundleId
      );

      // Build group + add Swift sources to widget target
      const widgetGroup = project.addPbxGroup(
        [...widgetSources, 'Info.plist'],
        WIDGET_TARGET_NAME,
        WIDGET_TARGET_NAME
      );
      const mainGroupKey = project.getFirstProject().firstProject.mainGroup;
      project.addToPbxGroup(widgetGroup.uuid, mainGroupKey);

      project.addBuildPhase(
        widgetSources.map((f) => `${WIDGET_TARGET_NAME}/${f}`),
        'PBXSourcesBuildPhase',
        'Sources',
        target.uuid
      );
      project.addBuildPhase(
        ['SwiftUI.framework', 'WidgetKit.framework', 'ActivityKit.framework'],
        'PBXFrameworksBuildPhase',
        'Frameworks',
        target.uuid
      );
      project.addBuildPhase([], 'PBXResourcesBuildPhase', 'Resources', target.uuid);

      const configs = project.pbxXCBuildConfigurationSection();
      const targetConfigList =
        project.pbxXCConfigurationList()[target.pbxNativeTarget.buildConfigurationList];
      for (const ref of targetConfigList?.buildConfigurations || []) {
        const cfg = configs[ref.value];
        if (!cfg || !cfg.buildSettings) continue;
        Object.assign(cfg.buildSettings, {
          PRODUCT_BUNDLE_IDENTIFIER: `"${widgetBundleId}"`,
          INFOPLIST_FILE: `"${WIDGET_TARGET_NAME}/Info.plist"`,
          IPHONEOS_DEPLOYMENT_TARGET: '"16.2"',
          SWIFT_VERSION: '"5.0"',
          SKIP_INSTALL: 'YES',
          GENERATE_INFOPLIST_FILE: 'NO',
          TARGETED_DEVICE_FAMILY: '"1,2"',
          LD_RUNPATH_SEARCH_PATHS:
            '"$(inherited) @executable_path/Frameworks @executable_path/../../Frameworks"',
          CODE_SIGN_STYLE: 'Automatic',
        });
      }
    }

    return mod;
  });

const withDynamicIslandLiveActivity = (config) => {
  config = withLiveActivityInfoPlist(config);
  config = withLiveAlertsAndroidManifest(config);
  config = withLiveActivityXcodeTarget(config);
  return config;
};

module.exports = createRunOncePlugin(
  withDynamicIslandLiveActivity,
  PLUGIN_NAME,
  PLUGIN_VERSION
);
