import React, { useContext, useEffect, useState } from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Text, IconButton, Button, Portal, Dialog, TextInput } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Dropdown } from 'react-native-element-dropdown';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ResumeContext } from '../context/ResumeContext';
import { useThemeContext } from '../context/ThemeContext';
import { ResumeConfiguration } from '../types/resume';
import { VisibilityTab } from '../components/config/VisibilityTab';
import {
  defaultConfigurations,
  getResumeWorkbenchSession,
  setResumeWorkbenchSession,
} from '../hooks/resumeWorkbenchSession';
import ResumePipelineFooter, { PIPELINE_FOOTER_BODY_CLEARANCE } from '../components/resume/ResumePipelineFooter';
import ResumePipelineRoadmap from '../components/resume/ResumePipelineRoadmap';

type FieldsSelectionScreenProps = {
  navigation?: any;
};

const FieldsSelectionScreen: React.FC<FieldsSelectionScreenProps> = ({ navigation }) => {
  const { resumeData, uiSettings, updateUiSettings } = useContext(ResumeContext) as any;
  const { theme } = useThemeContext();
  const insets = useSafeAreaInsets();

  const sessionSeed = getResumeWorkbenchSession(resumeData?.id);
  const [configurations, setConfigurations] = useState<ResumeConfiguration[]>(() => {
    const base = sessionSeed.configurations.length ? sessionSeed.configurations : defaultConfigurations(resumeData?.id);
    const overlayVis = uiSettings?.visibility_flags || uiSettings?.visibility;
    if (base[1]?.configType === 'targeted' && overlayVis && Object.keys(overlayVis).length) {
      base[1] = { ...base[1], visibility: { ...overlayVis } };
    }
    return base;
  });

  const [selectedConfigId, setSelectedConfigId] = useState<string>(sessionSeed.selectedConfigId);
  const [createDialogVisible, setCreateDialogVisible] = useState<boolean>(false);
  const [newConfigName, setNewConfigName] = useState<string>('');

  const activeConfig = configurations.find(c => c.id === selectedConfigId) || configurations[0];
  const isMain = activeConfig.configType === 'main';

  // Toggle Colour Scheme Helper
  const scheme = uiSettings?.toggleColorScheme || 'semantic';
  const getSwitchColors = () => {
    if (scheme === 'paper') {
      return { true: '#6200EE', false: '#94a3b8' };
    }
    if (scheme === 'theme') {
      return { true: theme.accent, false: '#374151' };
    }
    // Semantic (default)
    return { true: '#22c55e', false: '#ef4444' };
  };

  const switchColors = getSwitchColors();

  // Dropdown options
  const dropdownData = [
    ...configurations.map(c => ({
      label: c.configType === 'main' ? `📄 ${c.name}` : `🎯 ${c.name}`,
      value: c.id
    })),
    { label: '➕ Create Targeted Resume...', value: '__CREATE__' }
  ];

  const persistCompileConfig = (config: ResumeConfiguration, visMap?: Record<string, boolean>) => {
    const isMainConfig = config.configType === 'main';
    const currentVis = visMap || config.visibility || {};
    const flags = isMainConfig
      ? Object.fromEntries(Object.entries(currentVis).filter(([k]) => k.toLowerCase().includes('mask') || k === 'idMask'))
      : currentVis;
    if (updateUiSettings) {
      updateUiSettings({
        ...(uiSettings || {}),
        isMain: isMainConfig,
        visibility_flags: flags,
        visibility: flags
      });
    }
  };

  useEffect(() => {
    persistCompileConfig(activeConfig);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setResumeWorkbenchSession({ configurations, selectedConfigId });
  }, [configurations, selectedConfigId]);

  const handleDropdownSelect = (item: any) => {
    if (item.value === '__CREATE__') {
      setNewConfigName('');
      setCreateDialogVisible(true);
    } else {
      setSelectedConfigId(item.value);
      let next = configurations.find(c => c.id === item.value);
      const overlayVis = uiSettings?.visibility_flags || uiSettings?.visibility;
      if (next?.configType === 'targeted' && overlayVis && !Object.keys(next.visibility || {}).length) {
        next = { ...next, visibility: { ...overlayVis } };
        setConfigurations((prev) => prev.map((c) => (c.id === next!.id ? next! : c)));
      }
      if (next) persistCompileConfig(next);
    }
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
      lastModified: new Date().toISOString()
    };
    setConfigurations([...configurations, newConfig]);
    setSelectedConfigId(newConfig.id);
    setCreateDialogVisible(false);
  };

  const isPopiaFlag = (itemId: string) => {
    const k = String(itemId).toLowerCase();
    return itemId === 'idMask' || itemId === 'pd_identity_mask' || itemId.startsWith('pd_addr_mask_') || itemId.startsWith('addr_mask_') || k.includes('mask');
  };

  const isVisible = (itemId: string, itemObj?: any) => {
    if (isMain && !isPopiaFlag(itemId)) return true; // Main Resume stays 100% visible for standard fields
    // Active configuration visibility map is authoritative
    if (activeConfig.visibility && activeConfig.visibility[itemId] !== undefined) {
      return activeConfig.visibility[itemId] !== false;
    }
    return true;
  };

  // Synchronized item visibility toggle
  const toggleItemVisibility = (itemId: string, category: string, index: number, itemObj?: any) => {
    if (isMain && !isPopiaFlag(itemId)) return;

    if (category === 'catalog') {
      const newStatus = index === 0;
      const currentVisMap = activeConfig.visibility || {};
      const newVisMap = { ...currentVisMap, [itemId]: newStatus };
      const updatedConfigs = configurations.map(c => c.id === selectedConfigId ? { ...c, visibility: newVisMap } : c);
      setConfigurations(updatedConfigs);
      persistCompileConfig({ ...activeConfig, visibility: newVisMap }, newVisMap);
      return;
    }

    const currentVis = isVisible(itemId, itemObj);
    const newStatus = !currentVis;

    // 1. Update local configuration visibility map
    const currentVisMap = activeConfig.visibility || {};
    const newVisMap = { ...currentVisMap, [itemId]: newStatus };
    const updatedConfigs = configurations.map(c => c.id === selectedConfigId ? { ...c, visibility: newVisMap } : c);
    setConfigurations(updatedConfigs);
    persistCompileConfig({ ...activeConfig, visibility: newVisMap }, newVisMap);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bgDark, paddingTop: Math.max(insets.top, 16) + 8 }]}>
      <ResumePipelineRoadmap
        activeStep="visibility"
        theme={theme}
        onNavigate={(id) => {
          const routes: Record<string, string> = { editor: 'Editor', formatting: 'Formatting', preview: 'Preview' };
          if (id === 'export') navigation.navigate('Preview', { focusExport: true });
          else if (routes[id]) navigation.navigate(routes[id]);
        }}
      />
      {/* Header Banner with Configuration Switcher & Top Segmented Control */}
      <View style={[styles.headerBanner, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
        <View style={styles.headerRow}>
          <TouchableOpacity
            style={[styles.navBtn, { backgroundColor: theme.bgDark, borderColor: theme.border }]}
            onPress={() => navigation.navigate('Editor')}
            activeOpacity={0.7}
          >
            <MaterialCommunityIcons name="arrow-left" size={20} color={theme.textPrimary} />
          </TouchableOpacity>

          <View style={{ flex: 1, marginHorizontal: 10 }}>
            <Text style={{ color: theme.textSecondary, fontSize: 10, textAlign: 'center', marginBottom: 2 }}>ACTIVE RESUME CONFIGURATION</Text>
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
          {isMain ? 'Main Resume: 100% visible (Locked ALL-ON)' : 'Targeted Resume: choose which fields appear on this CV'}
        </Text>
        <Text style={{ textAlign: 'center', color: theme.accent, fontSize: 12, fontWeight: 'bold', marginTop: 4 }}>
          Field Visibility
        </Text>
      </View>

      <View style={[styles.bodyCard, { backgroundColor: theme.bgSurface, borderColor: theme.border, marginBottom: PIPELINE_FOOTER_BODY_CLEARANCE + Math.max(insets.bottom, 0) }]}>
        <VisibilityTab
          resumeData={resumeData}
          activeConfig={activeConfig}
          isMain={isMain}
          isVisible={isVisible}
          toggleItemVisibility={toggleItemVisibility}
          switchColors={switchColors}
          theme={theme}
        />
      </View>

      <ResumePipelineFooter step="visibility" navigation={navigation} theme={theme} insets={insets} />

      {/* Create Targeted Resume Dialog */}
      <Portal>
        <Dialog visible={createDialogVisible} onDismiss={() => setCreateDialogVisible(false)} style={{ backgroundColor: theme.bgSurface, borderColor: theme.border, borderWidth: 1 }}>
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
            <Button textColor={theme.textSecondary} onPress={() => setCreateDialogVisible(false)}>Cancel</Button>
            <Button mode="contained" buttonColor={theme.accent} onPress={handleCreateTargeted}>Create</Button>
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
  segmentContainer: { flexDirection: 'row', borderWidth: 1, borderRadius: 10, padding: 3 },
  segmentTab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 8, borderRadius: 8 },
  segmentText: { fontSize: 12, fontWeight: 'bold' },
  bodyCard: { flex: 1, marginHorizontal: 8, marginTop: 8, marginBottom: 60, borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  footerCard: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, borderTopWidth: 1.5, zIndex: 100, elevation: 10 },
  footerIconBtn: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  actionBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 8, borderRadius: 20 },
});

export default FieldsSelectionScreen;
