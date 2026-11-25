import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Switch, StyleSheet } from 'react-native';
import { DatePickerController } from '@jobready/core';
import { ThemedDropdown } from './ThemedDropdown';

const MONTHS = [
  { label: '01 - Jan', value: '1' },
  { label: '02 - Feb', value: '2' },
  { label: '03 - Mar', value: '3' },
  { label: '04 - Apr', value: '4' },
  { label: '05 - May', value: '5' },
  { label: '06 - Jun', value: '6' },
  { label: '07 - Jul', value: '7' },
  { label: '08 - Aug', value: '8' },
  { label: '09 - Sep', value: '9' },
  { label: '10 - Oct', value: '10' },
  { label: '11 - Nov', value: '11' },
  { label: '12 - Dec', value: '12' }
];

interface DatePickerFieldProps {
  label?: string;
  value?: string;
  onChange: (value: string) => void;
  allowPresent?: boolean;
  disabled?: boolean;
}

/** Same year and month picker the web editor uses, backed by DatePickerController. */
export const DatePickerField: React.FC<DatePickerFieldProps> = ({
  label,
  value,
  onChange,
  allowPresent = false,
  disabled = false
}) => {
  const controller = useMemo(
    () => new DatePickerController({ initialValue: value || '', allowPresent }),
    [allowPresent]
  );
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const next = value || '';
    if (controller.getFormattedValue() !== next) {
      controller.setDate(next);
      setTick((n) => n + 1);
    }
  }, [controller, value]);

  const state = controller.getState();
  void tick;

  const years = useMemo(() => {
    const current = new Date().getFullYear();
    const list: Array<{ label: string; value: string }> = [];
    for (let year = current + 5; year >= 1960; year -= 1) {
      list.push({ label: String(year), value: String(year) });
    }
    return list;
  }, []);

  const commit = () => {
    onChange(controller.getFormattedValue());
    setTick((n) => n + 1);
  };

  return (
    <View style={styles.wrap}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={styles.row}>
        <ThemedDropdown
          style={styles.dropdown}
          data={years}
          value={state.year ? String(state.year) : null}
          placeholder="Year"
          disable={disabled || state.isPresent}
          onChange={(item) => {
            controller.setYear(Number(item.value));
            commit();
          }}
        />
        <ThemedDropdown
          style={styles.dropdown}
          data={MONTHS}
          value={state.month ? String(state.month) : null}
          placeholder="Month"
          disable={disabled || state.isPresent}
          onChange={(item) => {
            controller.setMonth(Number(item.value));
            commit();
          }}
        />
      </View>
      {allowPresent ? (
        <View style={styles.presentRow}>
          <Switch
            value={state.isPresent}
            disabled={disabled}
            onValueChange={(checked) => {
              controller.togglePresent(checked);
              commit();
            }}
          />
          <Text style={styles.presentLabel}>Currently Active / Present</Text>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { marginBottom: 8 },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#94a3b8',
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.4
  },
  row: { flexDirection: 'row', gap: 8 },
  dropdown: { flex: 1 },
  presentRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  presentLabel: { marginLeft: 8, color: '#94a3b8', fontSize: 13 }
});
