import React, { useCallback, useContext, useState } from 'react';
import { View, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { createMaterialTopTabNavigator } from '@react-navigation/material-top-tabs';
import { Text, Button, Portal, Dialog, RadioButton } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ResumeContext } from '../context/ResumeContext';
import PersonalDetails from '../components/PersonalDetails';
import Education from '../components/Education';
import Experience from '../components/Experience';
import References from '../components/References';
import Skills from '../components/Skills';

import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
import { useThemeContext } from '../context/ThemeContext';
import { createMockResumeData } from '../testing/testUtils';
import { buildCareerJsonBackup, careerJsonBackupFileName } from '@jobready/core';
import ExportActionModal from '../components/export/ExportActionModal';
import ResumePipelineFooter, { PIPELINE_FOOTER_BODY_CLEARANCE } from '../components/resume/ResumePipelineFooter';
import ResumePipelineRoadmap from '../components/resume/ResumePipelineRoadmap';

const Tab = createMaterialTopTabNavigator();

type EditorScreenProps = {
  route?: { params?: { resumeId?: string; isEditMode?: boolean } };
  navigation?: any;
};

const EditorScreen: React.FC<EditorScreenProps> = ({ route, navigation }) => {
  const resumeCtx = useContext(ResumeContext) as any;
  const { resumeData, updateResumeData, uiSettings, updateUiSettings, flushResumeData, saveStatus } = resumeCtx;
  const saveStatusLabel =
    saveStatus === 'unsaved' ? 'Unsaved changes'
      : saveStatus === 'saving' ? 'Saving…'
        : saveStatus === 'error' ? 'Could not save'
          : 'Saved';
  const saveStatusColor =
    saveStatus === 'unsaved' ? '#fbbf24'
      : saveStatus === 'saving' ? '#93c5fd'
        : saveStatus === 'error' ? '#f87171'
          : '#34d399';
  const { theme } = useThemeContext();
  const insets = useSafeAreaInsets();

  const [isEditMode, setIsEditMode] = useState<boolean>(route?.params?.isEditMode !== undefined ? route.params.isEditMode : true);
  const [settingsDialogVisible, setSettingsDialogVisible] = useState<boolean>(false);
  const [backupVisible, setBackupVisible] = useState(false);
  const [backupUri, setBackupUri] = useState<string | null>(null);
  const [backupName, setBackupName] = useState('');
  const [backupText, setBackupText] = useState('');

  const toggleColorScheme = uiSettings?.toggleColorScheme || 'semantic';
  const renderPersonal = useCallback(() => <PersonalDetails isEditMode={isEditMode} />, [isEditMode]);
  const renderEducation = useCallback(() => <Education isEditMode={isEditMode} />, [isEditMode]);
  const renderExperience = useCallback(() => <Experience isEditMode={isEditMode} />, [isEditMode]);
  const renderReferences = useCallback(() => <References isEditMode={isEditMode} />, [isEditMode]);
  const renderSkills = useCallback(() => <Skills isEditMode={isEditMode} />, [isEditMode]);

  const downloadJsonBackup = async () => {
    try {
      const body = buildCareerJsonBackup(resumeData ?? {});
      const fileName = careerJsonBackupFileName();
      const fileUri = `${FileSystem.cacheDirectory}${fileName}`;
      await FileSystem.writeAsStringAsync(fileUri, body);
      setBackupUri(fileUri);
      setBackupName(fileName);
      setBackupText(body);
      setBackupVisible(true);
    } catch (err) {
      Alert.alert('Error', 'Could not write the career record');
    }
  };

  // Atomic Rollback Guarantee for Reset Career Data
  const handleResetCareerData = () => {
    Alert.alert(
      "Reset Career Data",
      "Are you sure you want to clear your Source of Truth career data? An empty template will be generated on the spot.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reset",
          style: "destructive",
          onPress: () => {
            const backupData = JSON.parse(JSON.stringify(resumeData || {}));
            try {
              const emptyTemplate = createMockResumeData({
                id: resumeData?.id || 'source_of_truth',
                personal: { names: { firstName: '', Surname: '' }, contact: { Email: '', Phone: '' }, addresses: [] },
                experience: [],
                education: { tertiary: [], shortCourses: [], highschool: {}, artisanalCertifications: [], itCertifications: [], professionalCertifications: [], regulatoryCertifications: [], technicalCertifications: [] },
                skills: { Tech: [], Soft: [], NonAcadCerts: [], SystemsUsed: [] },
                References: []
              });
              updateResumeData(emptyTemplate);
              Alert.alert("Success", "Career data reset successfully. Empty template regenerated on the spot.");
              setSettingsDialogVisible(false);
            } catch (err) {
              // ATOMIC ROLLBACK GUARANTEE
              updateResumeData(backupData);
              Alert.alert("Error", "Failed to reset career data. Operation rolled back to preserve existing data.");
            }
          }
        }
      ]
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bgDark, paddingTop: Math.max(insets.top, 16) + 8 }]}>
      <ResumePipelineRoadmap
        activeStep="editor"
        theme={theme}
        onNavigate={(id) => {
          if (id === 'editor') return;
          if (id === 'export') {
            navigation.navigate('Preview', { focusExport: true });
            return;
          }
          const routes: Record<string, string> = {
            visibility: 'FieldsSelection',
            formatting: 'Formatting',
            preview: 'Preview',
          };
          if (routes[id]) navigation.navigate(routes[id]);
        }}
      />
      <View style={[styles.iconToolbar, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
        <TouchableOpacity
          style={[
            styles.toolbarIcon,
            {
              borderColor: isEditMode ? '#059669' : '#dc2626',
              backgroundColor: isEditMode ? '#10b981' : '#ef4444',
            },
          ]}
          onPress={() => setIsEditMode(!isEditMode)}
          accessibilityLabel={isEditMode ? 'Edit mode on' : 'Read only'}
        >
          <MaterialCommunityIcons name={isEditMode ? 'pencil' : 'pencil-off'} size={20} color="#fff" />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.toolbarIcon, { borderColor: theme.border, backgroundColor: theme.bgDark }]}
          onPress={() => Alert.alert('Import', 'Import from file is available on web Career Data for now.')}
          accessibilityLabel="Import file"
        >
          <MaterialCommunityIcons name="folder-upload-outline" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.toolbarIcon, { borderColor: theme.border, backgroundColor: theme.bgDark }]}
          onPress={() => flushResumeData && flushResumeData()}
          accessibilityLabel="Save data"
        >
          <MaterialCommunityIcons name="content-save-outline" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <Text
          accessibilityLiveRegion="polite"
          style={[styles.saveStatus, { color: saveStatusColor }]}
        >
          {saveStatusLabel}
        </Text>
        <TouchableOpacity
          style={[styles.toolbarIcon, { borderColor: theme.border, backgroundColor: theme.bgDark }]}
          onPress={downloadJsonBackup}
          accessibilityLabel="Download JSON backup"
        >
          <MaterialCommunityIcons name="database-export" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
      </View>

      {/* Body Card Container wrapping Top Tab Navigator */}
      <View style={[styles.bodyCard, { backgroundColor: theme.bgDark, borderColor: theme.border, marginBottom: PIPELINE_FOOTER_BODY_CLEARANCE + Math.max(insets.bottom, 0) }]}>
        <Tab.Navigator
          screenOptions={{
            tabBarScrollEnabled: true,
            tabBarLabelStyle: { fontSize: 11, fontWeight: 'bold', textTransform: 'none', color: theme.textPrimary },
            tabBarItemStyle: { width: 'auto', paddingHorizontal: 12 },
            tabBarIndicatorStyle: { backgroundColor: theme.accent, height: 3 },
            tabBarStyle: { backgroundColor: theme.bgDark, borderBottomWidth: 1, borderBottomColor: theme.border },
          }}
        >
          {/* Exact Tab Order: Personal -> Education -> Experience -> References -> Skills */}
          <Tab.Screen name="Personal">{renderPersonal}</Tab.Screen>
          <Tab.Screen name="Education">{renderEducation}</Tab.Screen>
          <Tab.Screen name="Experience">{renderExperience}</Tab.Screen>
          <Tab.Screen name="References">{renderReferences}</Tab.Screen>
          <Tab.Screen name="Skills">{renderSkills}</Tab.Screen>
        </Tab.Navigator>
      </View>

      <ResumePipelineFooter
        step="editor"
        navigation={navigation}
        theme={theme}
        insets={insets}
        onSettingsPress={() => setSettingsDialogVisible(true)}
      />

      {/* Settings Gear Modal */}
      <Portal>
        <Dialog visible={settingsDialogVisible} onDismiss={() => setSettingsDialogVisible(false)}>
          <Dialog.Title>Resume Builder Settings</Dialog.Title>
          <Dialog.Content>
            <Text style={{ fontWeight: 'bold', marginBottom: 8, color: '#334155' }}>Toggle Colour Scheme Preference</Text>
            <RadioButton.Group
              onValueChange={value => updateUiSettings && updateUiSettings({ ...uiSettings, toggleColorScheme: value })}
              value={toggleColorScheme}
            >
              <View style={styles.radioRow}>
                <RadioButton value="semantic" />
                <Text style={{ fontSize: 13 }}>Semantic (Green = ON, Red = OFF)</Text>
              </View>
              <View style={styles.radioRow}>
                <RadioButton value="paper" />
                <Text style={{ fontSize: 13 }}>Paper Default (Purple = ON, Grey = OFF)</Text>
              </View>
              <View style={styles.radioRow}>
                <RadioButton value="theme" />
                <Text style={{ fontSize: 13 }}>Theme Accent (Accent = ON, Dark Grey = OFF)</Text>
              </View>
            </RadioButton.Group>

            <View style={{ height: 1, backgroundColor: '#e2e8f0', marginVertical: 15 }} />

            <Text style={{ fontWeight: 'bold', marginBottom: 6, color: '#b91c1c' }}>Career Data Management</Text>
            <Text style={{ fontSize: 12, color: '#64748b', marginBottom: 10 }}>
              Clearing Source of Truth career data will regenerate an empty template on the spot with atomic rollback safety.
            </Text>
            <Button mode="contained" buttonColor="#ef4444" textColor="#fff" icon="delete-sweep" onPress={handleResetCareerData}>
              Clear / Reset Career Data
            </Button>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setSettingsDialogVisible(false)}>Done</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      <ExportActionModal
        visible={backupVisible}
        onDismiss={() => setBackupVisible(false)}
        fileUri={backupUri}
        fileName={backupName}
        exportFormat="career_json"
        moduleDomain="Resumes"
        rawTextContent={backupText}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerBanner: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    gap: 8,
    marginHorizontal: 8,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  toolbarIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveStatus: {
    minWidth: 108,
    fontSize: 12,
    fontWeight: '700',
  },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subtitleCentered: {
    textAlign: 'center',
    fontSize: 11,
    marginTop: 4,
    fontWeight: '500',
  },
  bodyCard: {
    flex: 1,
    marginHorizontal: 8,
    marginTop: 8,
    marginBottom: PIPELINE_FOOTER_BODY_CLEARANCE,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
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
  radioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 2,
  },
});

export default EditorScreen;
