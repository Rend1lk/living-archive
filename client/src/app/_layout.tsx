import { GolosText_400Regular } from '@expo-google-fonts/golos-text/400Regular';
import { GolosText_600SemiBold } from '@expo-google-fonts/golos-text/600SemiBold';
import { Literata_400Regular } from '@expo-google-fonts/literata/400Regular';
import { useFonts } from 'expo-font';
import { Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { ArchiveProvider } from '../lib/archive';
import { SoundProvider } from '../lib/sound';
import { navigationTheme } from '../lib/theme';

export default function RootLayout() {
  const [loaded, failed] = useFonts({ GolosText_400Regular, GolosText_600SemiBold, Literata_400Regular });
  if (!loaded && !failed) return null;
  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style="light" />
      <ArchiveProvider>
        <SoundProvider>
          <Stack screenOptions={{ headerShown: false }} />
        </SoundProvider>
      </ArchiveProvider>
    </ThemeProvider>
  );
}
