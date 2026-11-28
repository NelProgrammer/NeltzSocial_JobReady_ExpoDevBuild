import React, { ReactNode } from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { EdgeInsets } from 'react-native-safe-area-context';

export type ResumePipelineStep = 'editor' | 'visibility' | 'formatting' | 'preview';

type StepLink = {
  label: string;
  route: string;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
};

const PREVIOUS: Record<ResumePipelineStep, StepLink> = {
  editor: { label: 'Hub', route: 'Hub', icon: 'home-outline' },
  visibility: { label: 'Career Data', route: 'Editor', icon: 'chevron-left' },
  formatting: { label: 'Field Visibility', route: 'FieldsSelection', icon: 'chevron-left' },
  preview: { label: 'Formatting', route: 'Formatting', icon: 'chevron-left' },
};

const NEXT: Partial<Record<ResumePipelineStep, StepLink>> = {
  editor: { label: 'Field Visibility', route: 'FieldsSelection' },
  visibility: { label: 'Formatting & Layout', route: 'Formatting' },
  formatting: { label: 'Resume Preview', route: 'Preview' },
};

type ResumePipelineFooterProps = {
  step: ResumePipelineStep;
  navigation: { navigate: (route: string) => void };
  theme: { accent: string; bgDark: string; bgSurface: string; border: string; textPrimary: string };
  insets: EdgeInsets;
  centerOverride?: ReactNode;
  onTrailingPress?: () => void;
  trailingIcon?: keyof typeof MaterialCommunityIcons.glyphMap;
};

export const ResumePipelineFooter: React.FC<ResumePipelineFooterProps> = ({
  step,
  navigation,
  theme,
  insets,
  centerOverride,
  onTrailingPress,
  trailingIcon = 'cog-outline',
}) => {
  const prev = PREVIOUS[step];
  const next = NEXT[step];

  return (
    <View
      style={[
        styles.footerCard,
        {
          backgroundColor: theme.bgDark,
          borderColor: theme.border,
          height: 56 + Math.max(insets.bottom, 0),
          paddingBottom: Math.max(insets.bottom, 4),
        },
      ]}
    >
      <TouchableOpacity
        style={[styles.footerIconBtn, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
        onPress={() => navigation.navigate(prev.route)}
        activeOpacity={0.7}
        accessibilityLabel={prev.label}
        accessibilityRole="button"
      >
        <MaterialCommunityIcons name={prev.icon || 'chevron-left'} size={22} color={theme.textPrimary} />
      </TouchableOpacity>

      {centerOverride ?? (
        next ? (
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: theme.accent }]}
            onPress={() => navigation.navigate(next.route)}
            activeOpacity={0.8}
          >
            <Text style={styles.actionText}>{next.label}</Text>
            <MaterialCommunityIcons name="arrow-right" size={18} color="#fff" />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 120 }} />
        )
      )}

      <TouchableOpacity
        style={[styles.footerIconBtn, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
        onPress={onTrailingPress ?? (() => navigation.navigate('Hub'))}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={onTrailingPress ? 'Settings' : 'JobReady Hub'}
      >
        <MaterialCommunityIcons
          name={onTrailingPress ? trailingIcon : 'home-outline'}
          size={22}
          color={onTrailingPress ? theme.accent : theme.textPrimary}
        />
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  footerCard: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderTopWidth: 1.5,
    zIndex: 100,
    elevation: 10,
  },
  footerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 20,
  },
  actionText: { color: '#fff', fontWeight: 'bold', fontSize: 13, marginRight: 6 },
});

export default ResumePipelineFooter;