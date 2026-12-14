import Foundation
import ActivityKit
import SwiftUI
import WidgetKit

@available(iOS 16.1, *)
private extension Color {
  init(hexString: String) {
    let cleaned = hexString.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
    var intVal: UInt64 = 0
    Scanner(string: cleaned).scanHexInt64(&intVal)
    let r, g, b: UInt64
    switch cleaned.count {
    case 6:
      (r, g, b) = (intVal >> 16, (intVal >> 8) & 0xFF, intVal & 0xFF)
    default:
      (r, g, b) = (108, 97, 254)
    }
    self.init(
      .sRGB,
      red: Double(r) / 255.0,
      green: Double(g) / 255.0,
      blue: Double(b) / 255.0,
      opacity: 1.0
    )
  }
}

@available(iOS 16.1, *)
private func sfSymbol(for mode: String) -> String {
  switch mode {
  case "ongoing_call", "incoming_call":
    return "phone.fill"
  case "group_call":
    return "person.2.fill"
  case "voice_recording":
    return "mic.fill"
  case "screen_sharing":
    return "rectangle.on.rectangle"
  case "screen_recording":
    return "record.circle"
  case "break":
    return "cup.and.saucer.fill"
  case "transfer":
    return "arrow.down.circle.fill"
  case "critical_alert":
    return "exclamationmark.triangle.fill"
  default:
    return "clock.fill"
  }
}

@available(iOS 16.1, *)
struct MasterHrmsLiveActivityWidget: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: MasterHrmsActivityAttributes.self) { context in
      let accent = Color(hexString: context.state.accentHex)
      let startDate = Date(timeIntervalSince1970: context.state.timerStartMs / 1000.0)

      VStack(alignment: .leading, spacing: 10) {
        HStack(spacing: 10) {
          ZStack {
            Circle()
              .fill(accent.opacity(0.22))
              .frame(width: 34, height: 34)
            Image(systemName: sfSymbol(for: context.attributes.mode))
              .font(.system(size: 15, weight: .semibold))
              .foregroundColor(accent)
          }

          VStack(alignment: .leading, spacing: 2) {
            Text(context.state.title)
              .font(.subheadline.weight(.semibold))
              .foregroundColor(.white)
              .lineLimit(1)
            if !context.state.subtitle.isEmpty {
              Text(context.state.subtitle)
                .font(.caption)
                .foregroundColor(.white.opacity(0.72))
                .lineLimit(1)
            }
          }

          Spacer(minLength: 8)

          if context.state.timerStartMs > 0 {
            Text(startDate, style: .timer)
              .font(.system(.subheadline, design: .rounded).weight(.bold))
              .monospacedDigit()
              .foregroundColor(accent)
          } else if context.state.progress >= 0 {
            Text("\(Int(min(max(context.state.progress, 0), 1) * 100))%")
              .font(.caption.weight(.bold))
              .monospacedDigit()
              .foregroundColor(accent)
          } else if !context.state.shortText.isEmpty {
            Text(context.state.shortText)
              .font(.caption.weight(.bold))
              .foregroundColor(accent)
          }
        }

        if context.state.progress >= 0 {
          ProgressView(value: min(max(context.state.progress, 0), 1))
            .tint(accent)
        }
      }
      .padding(.horizontal, 16)
      .padding(.vertical, 14)
      .widgetURL(URL(string: context.attributes.deepLinkUrl))
      .activityBackgroundTint(Color(red: 0.043, green: 0.051, blue: 0.075))
      .activitySystemActionForegroundColor(.white)
    } dynamicIsland: { context in
      let accent = Color(hexString: context.state.accentHex)
      let startDate = Date(timeIntervalSince1970: context.state.timerStartMs / 1000.0)

      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          HStack(spacing: 6) {
            Image(systemName: sfSymbol(for: context.attributes.mode))
              .font(.system(size: 14, weight: .semibold))
              .foregroundColor(accent)
            Text("Master HRMS")
              .font(.caption2.weight(.semibold))
              .foregroundColor(.white.opacity(0.78))
          }
        }

        DynamicIslandExpandedRegion(.trailing) {
          if context.state.timerStartMs > 0 {
            Text(startDate, style: .timer)
              .font(.system(.caption, design: .rounded).weight(.bold))
              .monospacedDigit()
              .foregroundColor(accent)
          } else if context.state.progress >= 0 {
            Text("\(Int(min(max(context.state.progress, 0), 1) * 100))%")
              .font(.caption.weight(.bold))
              .monospacedDigit()
              .foregroundColor(accent)
          }
        }

        DynamicIslandExpandedRegion(.center) {
          Text(context.state.title)
            .font(.subheadline.weight(.semibold))
            .foregroundColor(.white)
            .lineLimit(1)
        }

        DynamicIslandExpandedRegion(.bottom) {
          VStack(alignment: .leading, spacing: 6) {
            if !context.state.subtitle.isEmpty {
              Text(context.state.subtitle)
                .font(.caption)
                .foregroundColor(.white.opacity(0.72))
                .lineLimit(1)
            }
            if context.state.progress >= 0 {
              ProgressView(value: min(max(context.state.progress, 0), 1))
                .tint(accent)
            }
          }
        }
      } compactLeading: {
        Image(systemName: sfSymbol(for: context.attributes.mode))
          .font(.system(size: 12, weight: .semibold))
          .foregroundColor(accent)
      } compactTrailing: {
        if context.state.timerStartMs > 0 {
          Text(startDate, style: .timer)
            .font(.system(.caption2, design: .rounded).weight(.bold))
            .monospacedDigit()
            .foregroundColor(accent)
            .frame(maxWidth: 52)
        } else if context.state.progress >= 0 {
          Text("\(Int(min(max(context.state.progress, 0), 1) * 100))%")
            .font(.caption2.weight(.bold))
            .monospacedDigit()
            .foregroundColor(accent)
        } else if !context.state.shortText.isEmpty {
          Text(context.state.shortText)
            .font(.caption2.weight(.bold))
            .foregroundColor(accent)
        } else {
          Circle()
            .fill(accent)
            .frame(width: 7, height: 7)
        }
      } minimal: {
        Image(systemName: sfSymbol(for: context.attributes.mode))
          .font(.system(size: 12, weight: .semibold))
          .foregroundColor(accent)
      }
      .widgetURL(URL(string: context.attributes.deepLinkUrl))
      .keylineTint(accent)
    }
  }
}
