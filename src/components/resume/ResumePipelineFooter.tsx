import React, { ReactNode } from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { EdgeInsets } from 'react-native-safe-area-context';
import { RESUME_PIPELINE_CHROME } from '@jobready/core';
import { ResumePipelineStep, adjacentSteps } from './pipelineSteps';

/** Reserve this much space above the fixed pipeline footer (excluding safe area). */
export const PIPELINE_FOOTER_BODY_CLEARANCE = 44;

type ResumePipelineFooterProps = {
  step: ResumePipelineStep;
  navigation: { navigate: (route: string, params?: object) => void };
  theme: { accent: string; bgDark: string; bgSurface: string; border: string; textPrimary: string };
  insets: EdgeInsets;
  onSettingsPress?: () => void;
  onExportFocus?: () => void;
  onPreviewFocus?: () => void;
  /** On Preview step, footer export icon runs export (format chosen on preview). */
  onExportDocument?: () => void;
  /** Fit / fullscreen tools rendered before the settings gear (Preview step). */
  rightTools?: ReactNode;
};

const iconBtn = (
  enabled: boolean,
  theme: ResumePipelineFooterProps['theme'],
  accent: boolean,
  name: keyof typeof MaterialCommunityIcons.glyphMap,
  onPress: () => void,
  label: string
) => (
  <TouchableOpacity
    style={[
      styles.footerIconBtn,
      {
        backgroundColor: accent && enabled ? theme.accent : theme.bgSurface,
        borderColor: accent && enabled ? theme.accent : theme.border,
      },
    ]}
    onPress={enabled ? onPress : undefined}
    activeOpacity={0.75}
    accessibilityLabel={label}
    accessibilityRole="button"
    disabled={!enabled}
  >
    <MaterialCommunityIcons
      name={name}
      size={accent ? 22 : 20}
      color={accent && enabled ? '#fff' : theme.textPrimary}
      style={{ opacity: enabled ? 1 : 0.4 }}
    />
  </TouchableOpacity>
);

export const ResumePipelineFooter: React.FC<ResumePipelineFooterProps> = ({
  step,
  navigation,
  theme,
  insets,
  onSettingsPress,
  onExportFocus,
  onPreviewFocus,
  onExportDocument,
  rightTools,
}) => {
  const { prev, current, next } = adjacentSteps(step);

  const goStep = (target: typeof prev) => {
    if (!target) return;
    if (target.id === 'export') {
      if (step === 'preview' && onExportDocument) {
        onExportDocument();
        return;
      }
      onExportFocus?.();
      navigation.navigate('Preview', { focusExport: true });
      return;
    }
    if (target.id === 'preview') {
      onPreviewFocus?.();
    }
    navigation.navigate(target.route, target.id === 'preview' ? { focusExport: false } : undefined);
  };

  return (
    <View
      style={[
        styles.footerCard,
        {
          backgroundColor: theme.bgDark,
          borderColor: theme.border,
          height: PIPELINE_FOOTER_BODY_CLEARANCE + Math.max(insets.bottom, 0),
          paddingBottom: Math.max(insets.bottom, 2),
        },
      ]}
    >
      {iconBtn(true, theme, false, RESUME_PIPELINE_CHROME.hub, () => navigation.navigate('Hub'), 'JobReady Hub')}

      <View style={styles.centerRow}>
        {iconBtn(
          !!prev,
          theme,
          false,
          prev?.icon || RESUME_PIPELINE_CHROME.prevFallback,
          () => goStep(prev),
          prev?.label || 'Previous step'
        )}
        {iconBtn(true, theme, true, current.icon, () => {}, current.label)}
        {iconBtn(
          !!next,
          theme,
          false,
          next?.icon || RESUME_PIPELINE_CHROME.nextFallback,
          () => goStep(next),
          next?.label || 'Next step'
        )}
      </View>

      <View style={styles.rightCluster}>
        {rightTools}
        {iconBtn(true, theme, false, RESUME_PIPELINE_CHROME.settings, () => onSettingsPress?.(), 'Settings')}
      </View>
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
    paddingHorizontal: 10,
    paddingTop: 4,
    borderTopWidth: 1.5,
    zIndex: 100,
    elevation: 10,
  },
  centerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  rightCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  footerIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerMiniPill: {
    minWidth: 30,
    height: 28,
    paddingHorizontal: 6,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default ResumePipelineFooter;
export type { ResumePipelineStep };