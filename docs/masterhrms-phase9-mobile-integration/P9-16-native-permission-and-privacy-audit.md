# Phase 9 — Native Permission & Privacy Audit

- **Android Permissions (17):** `USE_BIOMETRIC, USE_FINGERPRINT, ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION, CAMERA, POST_NOTIFICATIONS, READ_MEDIA_IMAGES, RECORD_AUDIO, MODIFY_AUDIO_SETTINGS, BLUETOOTH_CONNECT, USE_FULL_SCREEN_INTENT, FOREGROUND_SERVICE, FOREGROUND_SERVICE_MICROPHONE, FOREGROUND_SERVICE_CAMERA, FOREGROUND_SERVICE_MEDIA_PROJECTION, READ_MEDIA_VIDEO, READ_MEDIA_AUDIO`
- **iOS Info.plist Usage Keys (9):** `LSApplicationQueriesSchemes, NSFaceIDUsageDescription, NSLocationWhenInUseUsageDescription, NSCameraUsageDescription, NSPhotoLibraryUsageDescription, NSPhotoLibraryAddUsageDescription, NSMicrophoneUsageDescription, NSSpeechRecognitionUsageDescription, UIBackgroundModes`
- **Zero Background Location:** Verified `0` occurrences of `ACCESS_BACKGROUND_LOCATION`, `requestBackgroundPermissionsAsync`, or `startLocationUpdatesAsync`.
