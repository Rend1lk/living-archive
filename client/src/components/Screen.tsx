import { type ReactNode, useState } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
// Этот SafeAreaView, в отличие от обычного, знает высоту системной панели вкладок.
import { SafeAreaView as TabBarInset } from 'react-native-screens/experimental';

import { colors, space } from '../lib/theme';
import { T } from './ui';

type Props = { title: string; subtitle?: string; action?: ReactNode; onRefresh?: () => Promise<unknown>; children: ReactNode };

export function Screen({ title, subtitle, action, onRefresh, children }: Props) {
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    await onRefresh?.().finally(() => setRefreshing(false));
  };
  return (
    <TabBarInset style={styles.fill} edges={{ bottom: true }}>
      <SafeAreaView style={styles.fill} edges={['top', 'left', 'right']}>
        {/* iPhone сдвигает содержимое сам, см. automaticallyAdjustKeyboardInsets. */}
        <KeyboardAvoidingView style={styles.fill} behavior="padding" enabled={Platform.OS === 'android'}>
          <ScrollView
            contentContainerStyle={styles.content}
            automaticallyAdjustKeyboardInsets
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            refreshControl={onRefresh && <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} colors={[colors.brand]} />}>
            <View style={styles.header}>
              <View style={styles.titleRow}>
                <T kind="display" style={styles.title}>{title}</T>
                {action}
              </View>
              {subtitle && <T kind="muted">{subtitle}</T>}
            </View>
            {children}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </TabBarInset>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.ground },
  content: { padding: space.l, paddingTop: space.m, paddingBottom: space.xl, gap: space.l, width: '100%', maxWidth: 680, alignSelf: 'center' },
  header: { gap: space.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 44 },
  title: { flex: 1 },
});
