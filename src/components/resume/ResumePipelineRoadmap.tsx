import React, { useRef, useEffect } from 'react';
import { View, StyleSheet, Animated, PanResponder, LayoutChangeEvent, TouchableOpacity } from 'react-native';
import { Text } from 'react-native-paper';
import { PIPELINE_STEPS, ResumePipelineStep, stepIndex } from './pipelineSteps';

type ThemeSlice = {
  accent: string;
  bgDark: string;
  bgSurface: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
};

type Props = {
  activeStep: ResumePipelineStep;
  theme: ThemeSlice;
  onNavigate?: (step: ResumePipelineStep) => void;
};

const STEP_W = 156;

export const ResumePipelineRoadmap: React.FC<Props> = ({ activeStep, theme, onNavigate }) => {
  const index = stepIndex(activeStep);
  const containerWidth = useRef(0);
  const panX = useRef(new Animated.Value(0)).current;
  const dragStart = useRef(0);

  const centerOffset = () => {
    if (containerWidth.current <= 0) return 0;
    return containerWidth.current / 2 - (index * STEP_W + STEP_W / 2);
  };

  useEffect(() => {
    panX.setValue(centerOffset());
  }, [activeStep, index]);

  const snapToBase = () => {
    Animated.spring(panX, {
      toValue: centerOffset(),
      useNativeDriver: true,
      tension: 80,
      friction: 12,
    }).start();
  };

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6,
      onPanResponderGrant: () => {
        panX.stopAnimation((v) => {
          dragStart.current = v;
        });
      },
      onPanResponderMove: (_, g) => {
        panX.setValue(dragStart.current + g.dx);
      },
      onPanResponderRelease: () => {
        snapToBase();
      },
      onPanResponderTerminate: () => {
        snapToBase();
      },
    })
  ).current;

  const onLayout = (e: LayoutChangeEvent) => {
    containerWidth.current = e.nativeEvent.layout.width;
    panX.setValue(centerOffset());
  };

  return (
    <View
      style={[styles.shell, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
      onLayout={onLayout}
    >
      <Animated.View
        style={[styles.track, { transform: [{ translateX: panX }] }]}
        {...panResponder.panHandlers}
      >
        {PIPELINE_STEPS.map((step) => {
          const isActive = step.id === activeStep;
          return (
            <TouchableOpacity
              key={step.id}
              activeOpacity={0.85}
              disabled={!onNavigate}
              onPress={() => onNavigate?.(step.id)}
              style={[
                styles.stepCard,
                {
                  width: STEP_W,
                  borderColor: isActive ? theme.accent : theme.border,
                  backgroundColor: theme.bgDark,
                  opacity: isActive ? 1 : 0.88,
                },
              ]}
            >
              <View
                style={[
                  styles.stepNum,
                  {
                    backgroundColor: isActive ? theme.accent : theme.bgSurface,
                    borderColor: theme.border,
                  },
                ]}
              >
                <Text style={{ color: isActive ? '#fff' : theme.textSecondary, fontSize: 10, fontWeight: '800' }}>
                  {step.num}
                </Text>
              </View>
              <Text
                numberOfLines={1}
                style={{
                  flex: 1,
                  color: isActive ? theme.textPrimary : theme.textSecondary,
                  fontSize: 10,
                  fontWeight: isActive ? '700' : '600',
                  marginLeft: 6,
                }}
              >
                {step.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  shell: {
    marginHorizontal: 8,
    marginTop: 2,
    marginBottom: 4,
    borderRadius: 10,
    borderWidth: 1,
    height: 46,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  stepCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1.5,
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginHorizontal: 4,
  },
  stepNum: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default ResumePipelineRoadmap;