# mobile.md — React Native + Expo Patterns Reference

> Load this file when building React Native / Expo features, navigation, animations, or NativeWind styling.

---

## REACT NATIVE + EXPO vs FLUTTER — DECISION GUIDE

**Default choice: React Native + Expo.** For all Proveli mobile apps, use Expo unless the specific conditions below apply.

### React Native + Expo — when to use (default)
- Your team knows React and TypeScript — zero new language to learn
- The app shares logic with a Next.js web app (hooks, schemas, API calls reuse directly)
- You need OTA updates (ship JS fixes without app store review — Expo EAS Update)
- Fast MVP and iteration speed matters
- Internal business tools (inventory, CRM, dashboards, forms)
- Any app in this Proveli workspace — use Expo

### Flutter — when to consider (exception case)
- The app is animation-heavy or graphics-intensive (game-like UIs, complex custom rendering)
- A dedicated mobile team with Dart experience already exists
- You need true native performance for 60+ fps complex animations
- The app has zero code-sharing need with any web app

### Deployment comparison

| Factor | Expo (React Native) | Flutter |
|--------|--------------------|---------| 
| App store submission | EAS Submit — automated | Manual or Fastlane |
| OTA updates | ✓ Expo EAS Update (JS changes, no store review) | ✗ Every update needs store review |
| Build times | Fast via EAS cloud builders | Slower, larger binaries |
| First-time setup | `eas build` — minimal config | More complex native setup |
| Web code reuse | ✓ Full — same hooks, schemas, API | ✗ Separate Dart codebase entirely |
| Language | TypeScript (same as web) | Dart (separate skill set) |
| Runtime performance | Good for business apps | Faster for graphics-heavy |

**Verdict for Proveli:** React Native + Expo wins on every dimension that matters for internal business tools. Flutter is only worth the complexity cost for a specialized app that a dedicated mobile team will own long-term.

---

## STACK

```
React Native + Expo (managed workflow)
Expo Router       → file-based navigation (same mental model as Next.js App Router)
NativeWind        → Tailwind CSS for React Native (same classes as web)
Reanimated        → performant animations (runs on UI thread, not JS thread)
Expo EAS          → cloud builds + OTA updates + store submissions
FlashList         → high-performance lists (@shopify/flash-list)
expo-image        → optimized image component
Same state/form/validation as web: Zustand, React Hook Form, Zod
```

---

## EXPO ROUTER STRUCTURE

```
app/
  _layout.tsx          → Root layout (fonts, providers, auth gate)
  (auth)/
    _layout.tsx
    sign-in.tsx
    sign-up.tsx
  (tabs)/
    _layout.tsx         → Tab bar definition
    index.tsx           → Home tab
    profile.tsx         → Profile tab
  [id].tsx              → Dynamic route
  +not-found.tsx        → 404 screen
```

---

## ROOT LAYOUT PATTERN

```typescript
// app/_layout.tsx
import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { ClerkProvider } from '@clerk/clerk-expo';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

SplashScreen.preventAutoHideAsync();
const queryClient = new QueryClient();

export default function RootLayout() {
  const [loaded] = useFonts({ /* custom fonts if needed beyond system */ });

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);

  if (!loaded) return null;

  return (
    <ClerkProvider publishableKey={process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!}>
      <QueryClientProvider client={queryClient}>
        <Stack screenOptions={{ headerShown: false }} />
      </QueryClientProvider>
    </ClerkProvider>
  );
}
```

---

## AUTH GATE PATTERN

```typescript
// app/(tabs)/_layout.tsx
import { Redirect, Tabs } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';

export default function TabsLayout() {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) return null;
  if (!isSignedIn) return <Redirect href="/sign-in" />;

  return (
    <Tabs>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}
```

---

## NATIVEWIND USAGE

Same Tailwind classes as web. NativeWind translates them to React Native StyleSheet.

```typescript
// ✓ Use className — same as web
<View className="flex-1 bg-white px-4 py-6">
  <Text className="text-2xl font-bold text-gray-900">Title</Text>
  <Text className="text-sm text-gray-500 mt-1">Subtitle</Text>
</View>

// ✓ Conditional classes with cn()
<View className={cn('rounded-xl p-4', isActive && 'bg-blue-50')} />

// ✗ Never mix StyleSheet.create and NativeWind on the same element
```

---

## REANIMATED — ANIMATION PATTERNS

Always use Reanimated for animations — runs on UI thread, not JS thread.

```typescript
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  FadeIn,
  FadeOut,
} from 'react-native-reanimated';

// Declarative entering/exiting
<Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(150)}>
  {content}
</Animated.View>

// Gesture-driven spring
export function PressableCard({ children }: { children: React.ReactNode }) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        onPressIn={() => { scale.value = withSpring(0.97); }}
        onPressOut={() => { scale.value = withSpring(1); }}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}
```

---

## HIGH-PERFORMANCE LISTS

Always use FlashList, never FlatList for lists > 20 items.

```typescript
import { FlashList } from '@shopify/flash-list';

<FlashList
  data={items}
  renderItem={({ item }) => <ItemCard item={item} />}
  estimatedItemSize={80}  // required — height of each item in px
  keyExtractor={(item) => item.id}
  onEndReached={fetchNextPage}
  onEndReachedThreshold={0.5}
/>
```

---

## SHARED API LAYER

Mobile uses the same Next.js Route Handlers as web. Hooks work on both platforms.

```typescript
// hooks/use-resources.ts — shared between web and mobile
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? process.env.NEXT_PUBLIC_APP_URL;

export function useResources() {
  return useQuery({
    queryKey: ['resources'],
    queryFn: async () => {
      const res = await fetch(`${API_URL}/api/resources`);
      if (!res.ok) throw new Error('Failed to fetch');
      return res.json();
    },
  });
}
```

---

## ENVIRONMENT VARIABLES (Expo)

```env
# Expo uses EXPO_PUBLIC_ prefix — same concept as Next.js NEXT_PUBLIC_
EXPO_PUBLIC_API_URL=https://yourapp.vercel.app
EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
EXPO_PUBLIC_APP_NAME=inventory
```

---

## EAS BUILDS & DEPLOYMENT

```bash
# Install
pnpm add -g eas-cli && eas login

# Configure (first time)
eas build:configure

# Development build (installs on device, enables local debugging)
eas build --profile development --platform ios

# Preview build (internal testing — no store review)
eas build --profile preview --platform all

# Production build
eas build --profile production --platform all

# OTA update (JS-only changes — no store review needed)
eas update --branch production --message "Fix: inventory count display"

# Store submission
eas submit --platform ios    # uploads to App Store Connect
eas submit --platform android # uploads to Play Console
```

### eas.json
```json
{
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal"
    },
    "preview": {
      "distribution": "internal",
      "android": { "buildType": "apk" }
    },
    "production": {
      "autoIncrement": true
    }
  },
  "submit": {
    "production": {
      "ios": { "appleId": "your@email.com", "ascAppId": "123456789" },
      "android": { "serviceAccountKeyPath": "./google-service-account.json" }
    }
  }
}
```

---

## PERFORMANCE RULES

- `FlashList` for all lists — never `FlatList`
- `Reanimated` for all animations — never `Animated` from React Native core
- `expo-image` instead of React Native `Image`
- Avoid heavy computation on JS thread — use worklets for animations
- `React.memo` for expensive list item components
- `useCallback` for callbacks passed to list items
- Never import `*` from icon libraries — import individually
