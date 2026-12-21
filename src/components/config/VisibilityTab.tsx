import React, { useState } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Text, Card, Switch, IconButton, Divider } from 'react-native-paper';
import { careerForVisibility, visibilityCatalog, VisibilitySwitch } from '@jobready/core';

interface VisibilityTabProps {
  resumeData: any;
  activeConfig: any;
  isMain: boolean;
  isVisible: (itemId: string, itemObj?: any) => boolean;
  toggleItemVisibility: (itemId: string, category: string, index: number, itemObj?: any) => void;
  switchColors: { true: string; false: string };
  theme: any;
}

export const VisibilityTab: React.FC<VisibilityTabProps> = ({
  resumeData,
  activeConfig,
  isMain,
  isVisible,
  toggleItemVisibility,
  switchColors,
  theme,
}) => {
  const groups = visibilityCatalog(careerForVisibility(resumeData));
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(groups.map((group) => [group.id, true]))
  );

  const shown = (row: VisibilitySwitch) => {
    if (isMain && !row.popia) return true;
    const map = activeConfig?.visibility || activeConfig?.visibility_flags || {};
    if (map[row.flag] === undefined) {
      return row.defaultOn === false ? false : isVisible(row.flag);
    }
    return map[row.flag] !== false;
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 10, paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
      {groups.map((group) => (
        <Card key={group.id} style={[styles.card, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
          <TouchableOpacity onPress={() => setExpanded((prev) => ({ ...prev, [group.id]: !prev[group.id] }))} accessibilityRole="button">
            <Card.Title
              title={group.title}
              subtitle={group.note || `${group.switches.length} switch${group.switches.length === 1 ? '' : 'es'}`}
              titleStyle={[styles.cardTitle, { color: theme.textPrimary }]}
              subtitleStyle={[styles.cardSubtitle, { color: theme.textSecondary }]}
              right={(props) => (
                <IconButton
                  {...props}
                  icon={expanded[group.id] ? 'chevron-up' : 'chevron-down'}
                  iconColor={theme.textSecondary}
                  onPress={() => setExpanded((prev) => ({ ...prev, [group.id]: !prev[group.id] }))}
                />
              )}
            />
          </TouchableOpacity>
          {expanded[group.id] && (
            <Card.Content>
              <Divider style={{ marginBottom: 12, backgroundColor: theme.border }} />
              {group.switches.map((row) => (
                <View key={row.flag} style={styles.itemRow}>
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={[styles.kindLabel, { color: row.kind === 'mask' ? '#d97706' : theme.textSecondary }]}>
                      {row.kind === 'mask' ? 'Mask (POPIA)' : 'Include'}
                    </Text>
                    <Text style={[styles.itemLabel, { color: theme.textPrimary }]}>{row.title}</Text>
                    {row.subtitle ? <Text style={[styles.itemSubLabel, { color: theme.textSecondary }]}>{row.subtitle}</Text> : null}
                  </View>
                  <Switch
                    value={shown(row)}
                    onValueChange={() => toggleItemVisibility(row.flag, 'catalog', shown(row) ? 1 : 0)}
                    disabled={isMain && !row.popia}
                    trackColor={switchColors}
                  />
                </View>
              ))}
            </Card.Content>
          )}
        </Card>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  card: { marginBottom: 12, borderRadius: 12, borderWidth: 1 },
  cardTitle: { fontSize: 14, fontWeight: 'bold' },
  cardSubtitle: { fontSize: 11 },
  itemRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 5 },
  kindLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase', marginBottom: 2 },
  itemLabel: { fontSize: 12, fontWeight: '500' },
  itemSubLabel: { fontSize: 11 }
});
