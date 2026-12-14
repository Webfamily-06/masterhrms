import SwiftUI
import WidgetKit

@main
struct MasterHrmsWidgetBundle: WidgetBundle {
  var body: some Widget {
    if #available(iOS 16.1, *) {
      MasterHrmsLiveActivityWidget()
    }
  }
}
