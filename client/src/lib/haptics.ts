import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const run = (ios: () => Promise<void>, android: Haptics.AndroidHaptics) => {
  if (Platform.OS === 'ios') ios().catch(() => {});
  if (Platform.OS === 'android') Haptics.performAndroidHapticsAsync(android).catch(() => {});
};

export const haptics = {
  select: () => run(Haptics.selectionAsync, Haptics.AndroidHaptics.Context_Click),
  record: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium), Haptics.AndroidHaptics.Long_Press),
  success: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success), Haptics.AndroidHaptics.Confirm),
};
