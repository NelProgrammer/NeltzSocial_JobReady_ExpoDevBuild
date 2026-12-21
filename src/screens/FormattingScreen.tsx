import React, { useContext, useEffect, useState } from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Text, Button, Portal, Dialog, TextInput } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Dropdown } from 'react-native-element-dropdown';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ResumeContext } from '../context/ResumeContext';
import { useThemeContext } from '../context/ThemeContext';
import { ResumeConfiguration } from '../types/resume';
import { FormattingTab } from '../components/config/FormattingTab';
import {
  getResumeWorkbenchSession,
  setResumeWorkbenchSession,
} from '../hooks/resumeWorkbenchSession';
import ResumePipelineFooter, { PIPELINE_FOOTER_BODY_CLEARANCE } from '../components/resume/ResumePipelineFooter';
import ResumePipelineRoadmap from '../components/resume/ResumePipelineRoadmap';

type FormattingScreenProps = {
  navigation?: any;
};

const FormattingScreen: React.FC<FormattingScreenProps> = ({ navigation }) => {
  const { resumeData, uiSettings, updateUiSettings } = useContext(ResumeContext) as any;
  const { theme } = useThemeContext();
  const insets = useSafeAreaInsets();

  const initial = getResumeWorkbenchSession(resumeData?.id);
  const [configurations, setConfigurations] = useState<ResumeConfiguration[]>(initial.configurations);
  const [selectedConfigId, setSelectedConfigId] = useState<string>(initial.selectedConfigId);
  const [createDialogVisible, setCreateDialogVisible] = useState(false);
  const [newConfigName, setNewConfigName] = useState('');

  const activeConfig = configurations.find((c) => c.id === selectedConfigId) || configurations[0];
  const isMain = activeConfig.configType === 'main';

  const scheme = uiSettings?.toggleColorScheme || 'semantic';
  const getSwitchColors = () => {
    if (scheme === 'paper') return { true: '#6200EE', false: '#94a3b8' };
    if (scheme === 'theme') return { true: theme.accent, false: '#374151' };
    return { true: '#22c55e', false: '#ef4444' };
  };
  const switchColors = getSwitchColors();

  const dropdownData = [
    ...configurations.map((c) => ({
      label: c.configType === 'main' ? `📄 ${c.name}` : `🎯 ${c.name}`,
      value: c.id,
    })),
    { label: '➕ Create Targeted Resume...', value: '__CREATE__' },
  ];

  useEffect(() => {
    setResumeWorkbenchSession({ configurations, selectedConfigId });
  }, [configurations, selectedConfigId]);

  useEffect(() => {
    const overlayVis = uiSettings?.visibility_flags || uiSettings?.visibility;
    if (selectedConfigId !== 'targeted_sales' || !overlayVis || !Object.keys(overlayVis).length) return;
    const next = {
      ...activeConfig,
      visibility: { ...overlayVis, ...(activeConfig.visibility || {}) },
    };
    persistCompileConfig(next, next.visibility);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedConfigId, uiSettings?.visibility_flags, uiSettings?.visibility]);

  const persistCompileConfig = (config: ResumeConfiguration, visMap?: Record<string, boolean>) => {
    const isMainConfig = config.configType === 'main';
    const currentVis = visMap || config.visibility || {};
    const flags = isMainConfig
      ? Object.fromEntries(
          Object.entries(currentVis).filter(([k]) => k.toLowerCase().includes('mask') || k === 'idMask')
        )
      : currentVis;
    if (updateUiSettings) {
      updateUiSettings({
        ...(uiSettings || {}),
        isMain: isMainConfig,
        visibility_flags: flags,
        visibility: flags,
      });
    }
  };

  const handleDropdownSelect = (item: { value: string }) => {
    if (item.value === '__CREATE__') {
      setNewConfigName('');
      setCreateDialogVisible(true);
      return;
    }
    setSelectedConfigId(item.value);
    const next = configurations.find((c) => c.id === item.value);
    if (next) persistCompileConfig(next);
  };

  const handleCreateTargeted = () => {
    if (!newConfigName.trim()) return;
    const newConfig: ResumeConfiguration = {
      id: `targeted_${Date.now()}`,
      primaryResumeId: resumeData?.id || 'master',
      profileId: 'local_user',
      name: newConfigName.trim(),
      configType: 'targeted',
      visibility: {},
      certificationsVisibility: {},
      fieldParityIndicators: {},
      lastModified: new Date().toISOString(),
    };
    setConfigurations([...configurations, newConfig]);
    setSelectedConfigId(newConfig.id);
    setCreateDialogVisible(false);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bgDark, paddingTop: Math.max(insets.top, 16) + 8 }]}>
      <ResumePipelineRoadmap
        activeStep="formatting"
        theme={theme}
        onNavigate={(id) => {
          const routes: Record<string, string> = { editor: 'Editor', visibility: 'FieldsSelection', preview: 'Preview' };
          if (id === 'export') navigation.navigate('Preview', { focusExport: true });
          else if (routes[id]) navigation.navigate(routes[id]);
        }}
      />
      <View style={[styles.headerBanner, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
        <View style={styles.headerRow}>
          <TouchableOpacity
            style={[styles.navBtn, { backgroundColor: theme.bgDark, borderColor: theme.border }]}
            onPress={() => navigation.navigate('FieldsSelection')}
            activeOpacity={0.7}
          >
            <MaterialCommunityIcons name="arrow-left" size={20} color={theme.textPrimary} />
          </TouchableOpacity>
          <View style={{ flex: 1, marginHorizontal: 10 }}>
            <Text style={{ color: theme.textSecondary, fontSize: 10, textAlign: 'center', marginBottom: 2 }}>
              ACTIVE RESUME CONFIGURATION
            </Text>
            <Dropdown
              style={[styles.headerDropdown, { backgroundColor: theme.bgDark, borderColor: theme.border }]}
              dropdownPosition="auto"
              data={dropdownData}
              labelField="label"
              valueField="value"
              value={selectedConfigId}
              onChange={handleDropdownSelect}
              selectedTextStyle={{ color: theme.textPrimary, fontWeight: 'bold', fontSize: 13 }}
              itemTextStyle={{ fontSize: 13, color: theme.textPrimary }}
              containerStyle={{ backgroundColor: theme.bgSurface, borderColor: theme.border }}
            />
          </View>
          <View style={[styles.typeBadge, { backgroundColor: isMain ? theme.accent : '#3b82f6' }]}>
            <Text style={{ color: '#fff', fontSize: 10, fontWeight: 'bold' }}>{isMain ? 'MAIN' : 'TARGETED'}</Text>
          </View>
        </View>
        <Text style={[styles.subtitleCentered, { color: theme.textSecondary }]}>
          Formatting &amp; layout for the active resume configuration
        </Text>
        <Text style={{ textAlign: 'center', color: theme.accent, fontSize: 12, fontWeight: 'bold', marginTop: 4 }}>
          Formatting &amp; Layout
        </Text>
      </View>

      <View
        style={[
          styles.bodyCard,
          { backgroundColor: theme.bgSurface, borderColor: theme.border, marginBottom: PIPELINE_FOOTER_BODY_CLEARANCE + Math.max(insets.bottom, 0) },
        ]}
      >
        <FormattingTab
          uiSettings={uiSettings}
          updateUiSettings={updateUiSettings}
          theme={theme}
          switchColors={switchColors}
          isMain={isMain}
          resumeData={resumeData}
        />
      </View>

      <ResumePipelineFooter step="formatting" navigation={navigation} theme={theme} insets={insets} />

      <Portal>
        <Dialog
          visible={createDialogVisible}
          onDismiss={() => setCreateDialogVisible(false)}
          style={{ backgroundColor: theme.bgSurface, borderColor: theme.border, borderWidth: 1 }}
        >
          <Dialog.Title style={{ color: theme.textPrimary }}>Create Targeted Resume</Dialog.Title>
          <Dialog.Content>
            <TextInput
              label="Targeted Resume Name"
              value={newConfigName}
              onChangeText={setNewConfigName}
              mode="outlined"
              placeholder="e.g. Senior Sales CV"
              textColor={theme.textPrimary}
              style={{ backgroundColor: theme.bgDark }}
            />
          </Dialog.Content>
          <Dialog.Actions>
            <Button textColor={theme.textSecondary} onPress={() => setCreateDialogVisible(false)}>
              Cancel
            </Button>
            <Button mode="contained" buttonColor={theme.accent} onPress={handleCreateTargeted}>
              Create
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerBanner: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10, borderBottomWidth: 1 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navBtn: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  headerDropdown: { height: 38, borderWidth: 1, borderRadius: 8, paddingHorizontal: 8 },
  typeBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  subtitleCentered: { textAlign: 'center', fontSize: 11, marginTop: 6, marginBottom: 8 },
  bodyCard: { flex: 1, marginHorizontal: 8, marginTop: 8, marginBottom: 60, borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  footerCard: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderTopWidth: 1.5,
    zIndex: 100,
    elevation: 10,
  },
  footerIconBtn: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  actionBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 8, borderRadius: 20 },
});

export default FormattingScreen;