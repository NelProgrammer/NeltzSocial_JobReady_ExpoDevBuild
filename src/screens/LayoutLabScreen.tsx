// @ts-nocheck
import React, { useContext, useEffect, useMemo, useState } from 'react';
import { View, StyleSheet, ScrollView, Alert, TouchableOpacity } from 'react-native';
import { Text, TextInput, Button, Card, SegmentedButtons } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ResumeContext } from '../context/ResumeContext';
import { useThemeContext } from '../context/ThemeContext';
import {
  COMPILED_SECTION_SLOTS,
  compileResume,
  layoutLabDraftFromSidebar,
  regionsFromSlotAssignment,
  slugifyLayoutId,
  upsertCustomLayout,
  validateLayoutManifestForSave,
} from '@jobready/core';

const SLOT_LABELS = {
  header: 'Header & contact',
  summary: 'Executive summary',
  demographics: 'Personal / demographics',
  experience: 'Work experience',
  education: 'Education & certs',
  skills: 'Skills',
  languages: 'Languages',
  references: 'References',
  extra: 'Extra sections',
};

const THEME_OPTIONS = ['professional', 'modern', 'minimalist', 'chronological', 'functional'];

const LayoutLabScreen = ({ navigation }) => {
  const { resumeData, uiSettings, updateUiSettings, patchSessionUiSettings } = useContext(ResumeContext);
  const { theme } = useThemeContext();
  const insets = useSafeAreaInsets();

  const draft = useMemo(() => layoutLabDraftFromSidebar(), []);
  const [displayName, setDisplayName] = useState('');
  const [layoutId, setLayoutId] = useState('');
  const [idTouched, setIdTouched] = useState(false);
  const [colAId, setColAId] = useState(draft.columns[0].id);
  const [colBId, setColBId] = useState(draft.columns[1].id);
  const [colAWidth, setColAWidth] = useState(String(draft.columns[0].widthPercent));
  const colBWidthDisplay = String(Math.max(5, 100 - (Number(colAWidth) || 28)));
  const [assignments, setAssignments] = useState(() => {
    const map = {};
    for (const slot of COMPILED_SECTION_SLOTS) {
      const region = (draft.regions || []).find((r) => r.slots?.includes(slot));
      map[slot] = region?.columnId || colAId;
    }
    return map;
  });
  const [activeColumn, setActiveColumn] = useState(colAId);
  const [themeToken, setThemeToken] = useState(uiSettings?.previewThemeToken || uiSettings?.Layout || 'professional');
  const [sidebarBg, setSidebarBg] = useState('#f4f6f8');
  const [sidebarText, setSidebarText] = useState('#2c3e50');
  const [mainBg, setMainBg] = useState('#ffffff');
  const [demographicsExpanded, setDemographicsExpanded] = useState(false);

  const demographicFields = useMemo(() => {
    if (!resumeData) return [];
    const doc = compileResume(resumeData, uiSettings);
    return (doc.demographics || []).map((d) => d.label).filter(Boolean);
  }, [resumeData, uiSettings]);

  const [demoFieldAssign, setDemoFieldAssign] = useState(() => {
    const map = {};
    demographicFields.forEach((label) => {
      map[label] = colAId;
    });
    return map;
  });

  useEffect(() => {
    patchSessionUiSettings?.({ previewShowMarkup: true });
  }, [patchSessionUiSettings]);

  useEffect(() => {
    if (!demographicFields.length) return;
    setDemoFieldAssign((prev) => {
      const next = { ...prev };
      demographicFields.forEach((label) => {
        if (!next[label]) next[label] = colAId;
      });
      return next;
    });
  }, [demographicFields, colAId]);

  const syncIdFromName = (name) => {
    if (!idTouched) setLayoutId(slugifyLayoutId(name));
  };

  const assignSlot = (slot) => {
    setAssignments((prev) => ({ ...prev, [slot]: activeColumn }));
  };

  const buildManifest = () => {
    const wA = Math.max(5, Math.min(95, Number(colAWidth) || 28));
    const wB = Math.max(5, Math.min(95, 100 - wA));
    const colA = colAId.trim() || 'col_a';
    const colB = colBId.trim() || 'col_b';
    const columns = [
      {
        id: colA,
        widthPercent: wA,
        style: { background: sidebarBg, color: sidebarText },
      },
      { id: colB, widthPercent: wB, style: mainBg !== '#ffffff' ? { background: mainBg } : undefined },
    ];
    const regions = regionsFromSlotAssignment(columns, assignments);
    const id = layoutId.trim() || slugifyLayoutId(displayName);
    const demographicPlacements = demographicsExpanded
      ? demographicFields.map((fieldKey) => ({
          fieldKey,
          columnId: demoFieldAssign[fieldKey] || colA,
        }))
      : undefined;
    return {
      id,
      version: 1,
      displayName: displayName.trim() || id,
      status: 'active',
      engine: 'manifest_v1',
      themeToken,
      columns,
      regions,
      demographicPlacements,
    };
  };

  const saveLayout = (pinToStrip) => {
    const manifest = buildManifest();
    const errors = validateLayoutManifestForSave(manifest);
    if (errors.length) {
      Alert.alert('Cannot save layout', errors.join('\n'));
      return;
    }
    const custom = upsertCustomLayout(uiSettings?.custom_layouts, manifest);
    const strip = Array.isArray(uiSettings?.layoutStripIds) ? [...uiSettings.layoutStripIds] : [];
    const nextStrip = pinToStrip && !strip.includes(manifest.id) ? [...strip, manifest.id] : strip;
    updateUiSettings({
      ...uiSettings,
      custom_layouts: custom,
      layoutManifestId: manifest.id,
      layoutStripIds: nextStrip,
      previewThemeToken: themeToken,
    });
    Alert.alert('Layout saved', `"${manifest.displayName}" is active and in your catalog.`, [
      { text: 'OK', onPress: () => navigation.navigate('Preview') },
    ]);
  };

  const columnChoices = [
    { value: colAId, label: colAId || 'Column A' },
    { value: colBId, label: colBId || 'Column B' },
  ];

  return (
    <View style={[styles.root, { backgroundColor: theme.bgDark, paddingTop: Math.max(insets.top, 12) }]}>
      <View style={[styles.header, { borderColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={[styles.navBtn, { borderColor: theme.border }]}>
          <MaterialCommunityIcons name="arrow-left" size={22} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={{ color: theme.textPrimary, fontWeight: 'bold', fontSize: 17 }}>Layout Lab</Text>
          <Text style={{ color: theme.textSecondary, fontSize: 11 }}>Author a two-column manifest_v1 layout</Text>
        </View>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={{ paddingBottom: 24 + insets.bottom }}>
        <Card style={[styles.card, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
          <Card.Content>
            <Text style={[styles.label, { color: theme.textSecondary }]}>Display name</Text>
            <TextInput
              mode="outlined"
              value={displayName}
              onChangeText={(t) => {
                setDisplayName(t);
                syncIdFromName(t);
              }}
              placeholder="e.g. My Sidebar CV"
              style={styles.input}
            />
            <Text style={[styles.label, { color: theme.textSecondary, marginTop: 10 }]}>Layout id</Text>
            <TextInput
              mode="outlined"
              value={layoutId}
              onChangeText={(t) => {
                setIdTouched(true);
                setLayoutId(t);
              }}
              autoCapitalize="none"
              style={styles.input}
            />
          </Card.Content>
        </Card>

        <Card style={[styles.card, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
          <Card.Content>
            <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>Header theme</Text>
            <Text style={{ color: theme.textSecondary, fontSize: 11, marginBottom: 8 }}>
              Professional / Modern styling for names, contacts, and section headers.
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
              {THEME_OPTIONS.map((t) => (
                <TouchableOpacity key={t} onPress={() => setThemeToken(t)} style={{ marginRight: 8 }}>
                  <Card style={[styles.layoutChip, { borderColor: themeToken === t ? theme.accent : theme.border }]}>
                    <Card.Content style={{ paddingVertical: 6, paddingHorizontal: 10 }}>
                      <Text style={{ color: themeToken === t ? theme.accent : theme.textPrimary, fontSize: 11 }}>{t}</Text>
                    </Card.Content>
                  </Card>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>Columns</Text>
            <Text style={{ color: theme.textSecondary, fontSize: 11, marginBottom: 8 }}>Sidebar colours</Text>
            <View style={styles.row2}>
              <View style={{ flex: 1, marginRight: 6 }}>
                <Text style={[styles.miniLabel, { color: theme.textSecondary }]}>Background</Text>
                <TextInput mode="outlined" dense value={sidebarBg} onChangeText={setSidebarBg} placeholder="#f4f6f8" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.miniLabel, { color: theme.textSecondary }]}>Text colour</Text>
                <TextInput mode="outlined" dense value={sidebarText} onChangeText={setSidebarText} placeholder="#2c3e50" />
              </View>
            </View>
            <Text style={[styles.miniLabel, { color: theme.textSecondary, marginTop: 8 }]}>Main column background (optional)</Text>
            <TextInput mode="outlined" dense value={mainBg} onChangeText={setMainBg} placeholder="#ffffff" style={{ marginBottom: 8 }} />
            <View style={styles.row2}>
              <View style={{ flex: 1, marginRight: 6 }}>
                <Text style={[styles.miniLabel, { color: theme.textSecondary }]}>Left id</Text>
                <TextInput mode="outlined" dense value={colAId} onChangeText={setColAId} />
              </View>
              <View style={{ width: 72 }}>
                <Text style={[styles.miniLabel, { color: theme.textSecondary }]}>Width %</Text>
                <TextInput mode="outlined" dense keyboardType="numeric" value={colAWidth} onChangeText={setColAWidth} />
              </View>
            </View>
            <View style={[styles.row2, { marginTop: 8 }]}>
              <View style={{ flex: 1, marginRight: 6 }}>
                <Text style={[styles.miniLabel, { color: theme.textSecondary }]}>Right id</Text>
                <TextInput mode="outlined" dense value={colBId} onChangeText={setColBId} />
              </View>
              <View style={{ width: 72 }}>
                <Text style={[styles.miniLabel, { color: theme.textSecondary }]}>Width %</Text>
                <TextInput mode="outlined" dense value={colBWidthDisplay} editable={false} />
              </View>
            </View>
          </Card.Content>
        </Card>

        <Card style={[styles.card, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
          <Card.Content>
            <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>Place sections</Text>
            <Text style={{ color: theme.textSecondary, fontSize: 11, marginBottom: 8 }}>
              Tap a section to assign it to the active column.
            </Text>
            <SegmentedButtons
              value={activeColumn}
              onValueChange={setActiveColumn}
              buttons={columnChoices}
              style={{ marginBottom: 12 }}
            />
            {COMPILED_SECTION_SLOTS.filter((slot) => slot !== 'demographics' || !demographicsExpanded).map((slot) => (
              <TouchableOpacity
                key={slot}
                onPress={() => assignSlot(slot)}
                style={[
                  styles.slotRow,
                  {
                    borderColor: assignments[slot] === activeColumn ? theme.accent : theme.border,
                    backgroundColor: theme.bgDark,
                  },
                ]}
              >
                <Text style={{ color: theme.textPrimary, flex: 1 }}>{SLOT_LABELS[slot] || slot}</Text>
                <Text style={{ color: theme.accent, fontSize: 11, fontWeight: 'bold' }}>{assignments[slot]}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              onPress={() => setDemographicsExpanded(!demographicsExpanded)}
              style={{ marginTop: 10, marginBottom: demographicsExpanded ? 8 : 0 }}
            >
              <Text style={{ color: theme.accent, fontWeight: 'bold', fontSize: 12 }}>
                {demographicsExpanded ? '▾' : '▸'} Split personal details per field
              </Text>
            </TouchableOpacity>
            {demographicsExpanded && demographicFields.length === 0 && (
              <Text style={{ color: theme.textSecondary, fontSize: 11 }}>Add personal details on Career Data first.</Text>
            )}
            {demographicsExpanded &&
              demographicFields.map((label) => (
                <TouchableOpacity
                  key={`demo-${label}`}
                  onPress={() => setDemoFieldAssign((prev) => ({ ...prev, [label]: activeColumn }))}
                  style={[
                    styles.slotRow,
                    {
                      borderColor: demoFieldAssign[label] === activeColumn ? theme.accent : theme.border,
                      backgroundColor: theme.bgDark,
                    },
                  ]}
                >
                  <Text style={{ color: theme.textPrimary, flex: 1 }}>{label}</Text>
                  <Text style={{ color: theme.accent, fontSize: 11 }}>{demoFieldAssign[label] || colAId}</Text>
                </TouchableOpacity>
              ))}
          </Card.Content>
        </Card>

        <Button mode="contained" style={[styles.btn, { backgroundColor: theme.accent }]} onPress={() => saveLayout(true)}>
          Save & pin to strip
        </Button>
        <Button mode="outlined" style={styles.btn} onPress={() => saveLayout(false)}>
          Save to catalog only
        </Button>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  navBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { flex: 1, paddingHorizontal: 12, paddingTop: 12 },
  card: { marginBottom: 12, borderWidth: 1, borderRadius: 12 },
  label: { fontSize: 11, fontWeight: '600', marginBottom: 4, textTransform: 'uppercase' },
  input: { marginBottom: 0 },
  sectionTitle: { fontWeight: 'bold', marginBottom: 8 },
  miniLabel: { fontSize: 10, marginBottom: 2 },
  row2: { flexDirection: 'row', alignItems: 'flex-end' },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 8,
    marginBottom: 6,
  },
  btn: { marginTop: 8, borderRadius: 12 },
  layoutChip: { borderWidth: 1, borderRadius: 8 },
});

export default LayoutLabScreen;