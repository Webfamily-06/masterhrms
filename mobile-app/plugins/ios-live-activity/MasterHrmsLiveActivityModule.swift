import Foundation
import ActivityKit
import React

@objc(MasterHrmsLiveActivity)
class MasterHrmsLiveActivityModule: NSObject {

  @objc
  static func requiresMainQueueSetup() -> Bool {
    return false
  }

  @objc
  func isSupported(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    if #available(iOS 16.1, *) {
      resolve(ActivityAuthorizationInfo().areActivitiesEnabled)
    } else {
      resolve(false)
    }
  }

  @objc
  func getCapabilities(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    if #available(iOS 16.1, *) {
      let enabled = ActivityAuthorizationInfo().areActivitiesEnabled
      resolve([
        "supported": true,
        "notificationsEnabled": enabled,
        "promotedSupported": enabled,
        "surfaceName": "Dynamic Island & Live Activities",
        "manufacturer": "Apple",
      ])
    } else {
      resolve([
        "supported": false,
        "notificationsEnabled": false,
        "promotedSupported": false,
        "surfaceName": "Unavailable (iOS < 16.1)",
        "manufacturer": "Apple",
      ])
    }
  }

  @objc
  func startOrUpdateActivity(
    _ payload: NSDictionary,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    guard #available(iOS 16.1, *) else {
      resolve(false)
      return
    }
    guard ActivityAuthorizationInfo().areActivitiesEnabled else {
      resolve(false)
      return
    }

    let activityId = (payload["id"] as? String) ?? "masterhrms-live"
    let mode = (payload["mode"] as? String) ?? "timer"
    let title = (payload["title"] as? String) ?? "Master HRMS"
    let subtitle = (payload["subtitle"] as? String) ?? ""
    let shortText = (payload["shortText"] as? String) ?? ""
    let deepLinkUrl = (payload["deepLinkUrl"] as? String) ?? "masterhrms:///(tabs)/home"
    let accentHex = (payload["accentHex"] as? String) ?? "#6C61FE"
    let timerStartMs = (payload["timerStartMs"] as? NSNumber)?.doubleValue ?? 0
    let progress = (payload["progress"] as? NSNumber)?.doubleValue ?? -1

    let state = MasterHrmsActivityAttributes.ContentState(
      title: title,
      subtitle: subtitle,
      shortText: shortText,
      accentHex: accentHex,
      timerStartMs: timerStartMs,
      progress: progress,
      updatedAtMs: Date().timeIntervalSince1970 * 1000.0
    )

    Task {
      let existing = Activity<MasterHrmsActivityAttributes>.activities
      if let current = existing.first(where: { $0.attributes.mode == mode && $0.attributes.activityId == activityId }) {
        if #available(iOS 16.2, *) {
          await current.update(ActivityContent(state: state, staleDate: nil))
        } else {
          await current.update(using: state)
        }
        resolve(true)
        return
      }

      for item in existing {
        if #available(iOS 16.2, *) {
          await item.end(nil, dismissalPolicy: .immediate)
        } else {
          await item.end(dismissalPolicy: .immediate)
        }
      }

      do {
        let attributes = MasterHrmsActivityAttributes(
          activityId: activityId,
          mode: mode,
          deepLinkUrl: deepLinkUrl
        )
        if #available(iOS 16.2, *) {
          _ = try Activity<MasterHrmsActivityAttributes>.request(
            attributes: attributes,
            content: ActivityContent(state: state, staleDate: nil),
            pushType: nil
          )
        } else {
          _ = try Activity<MasterHrmsActivityAttributes>.request(
            attributes: attributes,
            contentState: state,
            pushType: nil
          )
        }
        resolve(true)
      } catch {
        reject("LIVE_ACTIVITY_ERROR", error.localizedDescription, error)
      }
    }
  }

  @objc
  func endAllActivities(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    guard #available(iOS 16.1, *) else {
      resolve(true)
      return
    }
    Task {
      for activity in Activity<MasterHrmsActivityAttributes>.activities {
        if #available(iOS 16.2, *) {
          await activity.end(nil, dismissalPolicy: .immediate)
        } else {
          await activity.end(dismissalPolicy: .immediate)
        }
      }
      resolve(true)
    }
  }
}
