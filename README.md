# OttoAI Mobile

**Expo React Native mobile app for the TrueView platform**

This is the mobile application for the TrueView end-to-end sales intelligence platform, providing field sales reps with tools for appointment management, call tracking, and location services.

## 🏗️ Architecture

- **Framework:** Expo SDK 53 with React Native 0.79.2
- **Navigation:** React Navigation (Stack and Bottom Tab navigators)
- **Authentication:** Clerk Expo integration
- **Features:** Background location, audio recording, push notifications
- **Deployment:** EAS Build (Expo Application Services)

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ (required: v18.20.8)
- Expo CLI: `npm install -g @expo/cli`
- Expo Go app on your device (for development)

### Setup
```bash
# Install dependencies
npm install

# Start development server
npx expo start

# Start with tunnel (for external access)
npx expo start --tunnel
```

## 🔧 Environment Variables

Create a `.env` file in the root directory:

```env
# Backend API URL
EXPO_PUBLIC_API_URL=https://tv-mvp-test.fly.dev

# Clerk Authentication
EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=your_clerk_publishable_key
```

## 📱 Features

### Core Screens
- **Appointments** - Appointment management and scheduling
- **Calendar** - Calendar view with appointments
- **Audio Recording** - Call recording and transcription
- **Sales Report** - Report submission and tracking
- **Settings** - Configuration and preferences
- **Debug** - Development tools and testing

### Key Features
- **Background Location** - Geofencing and location tracking
- **Push Notifications** - Appointment reminders and updates
- **Audio Recording** - Call recording with transcription
- **Offline Storage** - Local data caching
- **Role-based Access** - Manager and rep permissions

### Navigation
- **Stack Navigator** - Screen transitions
- **Bottom Tab Navigator** - Main app navigation
- **Auth Guard** - Authentication protection

## 🚀 Deployment

### EAS Build (Recommended)
```bash
# Install EAS CLI
npm install -g eas-cli

# Login to Expo
eas login

# Configure build
eas build:configure

# Build for iOS
eas build --platform ios

# Build for Android
eas build --platform android
```

### App Store Deployment
```bash
# Submit to App Store
eas submit --platform ios

# Submit to Google Play
eas submit --platform android
```

## 📱 Development

### Local Development
```bash
# Start development server
npx expo start

# Scan QR code with Expo Go app
# Or press 'i' for iOS simulator
# Or press 'a' for Android emulator
```

### API Integration
The mobile app connects to the OttoAI backend API:
- **Base URL:** https://tv-mvp-test.fly.dev
- **Authentication:** Clerk JWT tokens
- **Multi-tenant:** All requests include company context

## 🔐 Permissions

The app requires several permissions:

### iOS
- **Location** - Background location for geofencing
- **Microphone** - Audio recording for calls
- **Notifications** - Push notifications

### Android
- **Location** - Background location for geofencing
- **Microphone** - Audio recording for calls
- **Notifications** - Push notifications

## 🧪 Testing

### Device Testing
```bash
# Install Expo Go on your device
# Scan QR code from expo start
# Test on physical device
```

### Simulator Testing
```bash
# iOS Simulator
npx expo start --ios

# Android Emulator
npx expo start --android
```

## 🔗 Related Repositories

- **Backend:** [ottoai-backend](https://github.com/tusharfilia/ottoai-backend)
- **Frontend:** [ottoai-frontend](https://github.com/tusharfilia/ottoai-frontend)
- **Documentation:** [ottoai-docs](https://github.com/tusharfilia/ottoai-docs)

## 📄 License

[Add your license here]

---

**Note:** This mobile app is part of the TrueView platform. See the main documentation in the ottoai-docs repository for complete platform information.