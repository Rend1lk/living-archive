import { GolosText_400Regular } from '@expo-google-fonts/golos-text/400Regular';
import { GolosText_500Medium } from '@expo-google-fonts/golos-text/500Medium';
import { GolosText_600SemiBold } from '@expo-google-fonts/golos-text/600SemiBold';
import { Literata_400Regular } from '@expo-google-fonts/literata/400Regular';
import { Literata_500Medium } from '@expo-google-fonts/literata/500Medium';
import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { ToastHost } from '../components/Toast';
import { ArchiveProvider } from '../lib/archive';
import { queryClient } from '../lib/queries';
import { SoundProvider } from '../lib/sound';
import { navigationTheme } from '../lib/theme';

export default function RootLayout() {
  const [loaded, failed] = useFonts({
    GolosText_400Regular, GolosText_500Medium, GolosText_600SemiBold, Literata_400Regular, Literata_500Medium,
  });
  if (!loaded && !failed) return null;
  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style="dark" />
      <QueryClientProvider client={queryClient}>
        <ArchiveProvider>
          <SoundProvider>
            <Stack screenOptions={{ headerShown: false }} />
            <ToastHost />
          </SoundProvider>
        </ArchiveProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
