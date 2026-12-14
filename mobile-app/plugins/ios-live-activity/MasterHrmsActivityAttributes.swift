import Foundation
import ActivityKit

@available(iOS 16.1, *)
public struct MasterHrmsActivityAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    public var title: String
    public var subtitle: String
    public var shortText: String
    public var accentHex: String
    public var timerStartMs: Double
    public var progress: Double
    public var updatedAtMs: Double

    public init(
      title: String,
      subtitle: String,
      shortText: String,
      accentHex: String,
      timerStartMs: Double,
      progress: Double,
      updatedAtMs: Double
    ) {
      self.title = title
      self.subtitle = subtitle
      self.shortText = shortText
      self.accentHex = accentHex
      self.timerStartMs = timerStartMs
      self.progress = progress
      self.updatedAtMs = updatedAtMs
    }
  }

  public var activityId: String
  public var mode: String
  public var deepLinkUrl: String

  public init(activityId: String, mode: String, deepLinkUrl: String) {
    self.activityId = activityId
    self.mode = mode
    self.deepLinkUrl = deepLinkUrl
  }
}
