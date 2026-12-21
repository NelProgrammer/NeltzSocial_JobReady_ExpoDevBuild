// @ts-nocheck
import React, { useContext, useState, useEffect, useRef, useMemo } from 'react';
import { View, StyleSheet, Alert, ScrollView, TouchableOpacity, Platform, useWindowDimensions } from 'react-native';
import { Button, Appbar, Text, Card, Portal, Modal, Switch } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { shareAsync } from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import { WebView } from 'react-native-webview';
import { ResumeContext } from '../context/ResumeContext';
import { useThemeContext } from '../context/ThemeContext';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { VIGNETTE_CSS } from '../constants/VignetteStyles';
import SmartPreviewer from '../components/preview/SmartPreviewer';
import ExportActionModal from '../components/export/ExportActionModal';
import { generateExportFileName } from '../services/ExportEngineService';
import {
    compileResume,
    compiledResumePlainText,
    renderLayoutFromSettings,
    renderLayoutOptionsForPreview,
    renderLayoutOptionsForExport,
    previewViewerRefreshToken,
    getBundledLayoutCatalog,
    listSelectableLayouts,
    normalizeLayoutStripIds,
    resolvePreviewLayoutStripIds,
    resolveLayoutManifest,
    findLayoutInCatalog,
    mergeCatalogWithCustom,
    mergeLayoutCatalogs,
    validateLayoutCatalog,
    cyclePreviewFitMode,
    normalizePreviewFitMode,
    cyclePageMarginPreset,
    toggleLayoutStripPin,
    mergeFormatSwitchBag,
    pageMarginSidesFromFormatSwitches,
    DEFAULT_PAGE_MARGIN_PX,
    previewFitModeIcon,
    previewFitCycleTooltip,
    previewMarkupModeIcon,
    previewMarkupToggleTooltip,
    previewExportBlockedByMarkup,
    pageMarginCycleTooltip,
    pageMarginPresetGlyph,
    footerBadgeForFit,
    footerBadgeForMargin,
    resolveFooterLabelMode,
    footerShowsTwoLines,
    pageMarginSidesLinked,
    PREVIEW_FOOTER_LABEL_MODES,
} from '@jobready/core';
import { AuthContext } from '../context/AuthContext';
import { printResume } from '../platform/printResume';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import ResumePipelineFooter, { PIPELINE_FOOTER_BODY_CLEARANCE } from '../components/resume/ResumePipelineFooter';
import ResumePipelineRoadmap from '../components/resume/ResumePipelineRoadmap';
import type { ResumePipelineStep } from '../components/resume/pipelineSteps';
import { MOBILE_EXPORT_FORMAT_OPTIONS } from '../components/resume/exportFormatOptions';

const BUNDLED_CATALOG = getBundledLayoutCatalog();

function layoutDisplayName(catalog, id) {
    return findLayoutInCatalog(catalog, id)?.displayName || id;
}

function resolveLayoutStripIds(uiSettings, catalog) {
    return normalizeLayoutStripIds(uiSettings?.layoutStripIds, catalog);
}

const PreviewScreen = ({ navigation, route }) => {
    const exportFocus = route?.params?.focusExport === true;
    const pipelineStep: ResumePipelineStep = exportFocus ? 'export' : 'preview';
    const { resumeData, updateResumeData, uiSettings, patchSessionUiSettings, updateUiSettings } = useContext(ResumeContext);
    const { user, backendUrl } = useContext(AuthContext);
    const [remoteCatalog, setRemoteCatalog] = useState(null);
    const { theme } = useThemeContext();
    const [loading, setLoading] = useState(false);
    const [exportFormat, setExportFormat] = useState(() => uiSettings?.previewExportFormat || 'pdf');
    const [previewUri, setPreviewUri] = useState(null);
    const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

    // Viewer Control State (Matching PDF Workbench)
    const fitMode = normalizePreviewFitMode(uiSettings?.previewFitMode);
    const previewShowMarkup = uiSettings?.previewShowMarkup === true;
    const formatBag = useMemo(() => mergeFormatSwitchBag(uiSettings || {}), [uiSettings]);
    const pageMarginPreset = formatBag.pageMarginPreset || 'normal';
    const pageMarginSides = useMemo(() => pageMarginSidesFromFormatSwitches(formatBag), [formatBag]);
    const [enableScroll, setEnableScroll] = useState(true);
    const [isFullScreenPreview, setIsFullScreenPreview] = useState(false);
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [settingsSections, setSettingsSections] = useState({
        layout: true,
        margins: true,
        viewer: false,
        footer: false,
    });

    // In-App Direct Export Modal State
    const [exportModalVisible, setExportModalVisible] = useState(false);
    const [exportedFileUri, setExportedFileUri] = useState(null);
    const [exportedFileName, setExportedFileName] = useState('');
    const [modalFormat, setModalFormat] = useState('pdf');

    const insets = useSafeAreaInsets();
    const { height: windowHeight } = useWindowDimensions();
    const previewHostHeight = Math.max(440, Math.min(760, Math.floor(windowHeight * 0.52)));

    useEffect(() => {
        const token = user?.accessToken;
        if (!token || !backendUrl) return;
        fetch(`${backendUrl.replace(/\/$/, '')}/sync/layout_catalog`, {
            headers: { Authorization: `Bearer ${token}` },
        })
            .then((r) => (r.ok ? r.json() : null))
            .then((c) => {
                if (!c || !Array.isArray(c.layouts)) return;
                if (validateLayoutCatalog(c).length > 0) return;
                setRemoteCatalog(c);
            })
            .catch(() => {});
    }, [user?.accessToken, backendUrl]);

    const profileCatalog = useMemo(() => {
        const base = mergeLayoutCatalogs(BUNDLED_CATALOG, remoteCatalog);
        return mergeCatalogWithCustom(base, uiSettings?.custom_layouts);
    }, [remoteCatalog, uiSettings?.custom_layouts]);
    const selectableLayouts = listSelectableLayouts(profileCatalog);
    const { manifest: activeManifest, migratedFromId } = resolveLayoutManifest(uiSettings, profileCatalog);
    const currentManifestId = activeManifest.id;
    const vignetteTheme =
        activeManifest.themeToken ||
        uiSettings?.previewThemeToken ||
        uiSettings?.Layout ||
        uiSettings?.['Document Settings']?.Layout ||
        'professional';

    const previewMatchExport = uiSettings?.previewMatchExport !== false;

    const previewUiSettings = useMemo(
        () => ({
            ...uiSettings,
            format_switches: formatBag,
            layoutManifestId: currentManifestId,
            Layout: activeManifest.themeToken || activeManifest.id || uiSettings?.Layout || 'professional',
        }),
        [uiSettings, formatBag, currentManifestId, activeManifest.id, activeManifest.themeToken]
    );

    const patchFormatSwitches = (patch) => {
        updateUiSettings?.({
            ...(uiSettings || {}),
            format_switches: { ...(uiSettings?.format_switches || {}), ...patch },
        });
    };

    const pageMarginLinkSides = pageMarginSidesLinked(formatBag);
    const footerLabelMode = resolveFooterLabelMode(uiSettings || {});
    const fitFooterBadge = footerBadgeForFit(fitMode, footerLabelMode);
    const marginFooterBadge = footerBadgeForMargin(pageMarginPreset, footerLabelMode);
    const footerTwoLines = footerShowsTwoLines(uiSettings || {});

    const adjustPageMarginDelta = (side, delta) => {
        const linked = side === 'all' || pageMarginLinkSides;
        const clamp = (n) => Math.max(0, Math.min(120, n));
        if (linked) {
            const v = clamp(pageMarginSides.top + delta);
            patchFormatSwitches({
                pageMarginPreset: 'custom',
                pageMarginLinkSides: true,
                pageMarginTop: v,
                pageMarginRight: v,
                pageMarginBottom: v,
                pageMarginLeft: v,
            });
            return;
        }
        const key = `pageMargin${side.charAt(0).toUpperCase()}${side.slice(1)}`;
        patchFormatSwitches({
            pageMarginPreset: 'custom',
            pageMarginLinkSides: false,
            [key]: clamp(pageMarginSides[side] + delta),
        });
    };

    const toggleSettingsSection = (key) => {
        setSettingsSections((s) => ({ ...s, [key]: !s[key] }));
    };

    const previewViewerKey = previewViewerRefreshToken({
        layoutManifestId: currentManifestId,
        previewExportFormat: exportFormat,
        previewFitMode: fitMode,
        previewShowMarkup,
        previewMatchExport,
        pageMarginPreset,
        pageMarginTop: pageMarginSides.top,
        pageMarginRight: pageMarginSides.right,
        pageMarginBottom: pageMarginSides.bottom,
        pageMarginLeft: pageMarginSides.left,
    });

    const manifestPreviewHtml = useMemo(() => {
        if (!resumeData) return null;
        try {
            const doc = compileResume(resumeData, previewUiSettings);
            const { html } = renderLayoutFromSettings(
                doc,
                previewUiSettings,
                renderLayoutOptionsForPreview(previewShowMarkup, previewMatchExport, { catalog: profileCatalog })
            );
            return html;
        } catch (err) {
            console.error('[PreviewScreen] renderLayoutFromSettings failed', err);
            return null;
        }
    }, [resumeData, previewUiSettings, profileCatalog, previewViewerKey]);
    const layoutStripPins = resolveLayoutStripIds(uiSettings, profileCatalog);
    const layoutStripShortcuts = resolvePreviewLayoutStripIds(uiSettings?.layoutStripIds, currentManifestId, profileCatalog);

    useEffect(() => {
        const next = uiSettings?.previewExportFormat || 'pdf';
        setExportFormat(next);
    }, [uiSettings?.previewExportFormat]);

    const pickExportFormat = (key) => {
        setExportFormat(key);
        patchSessionUiSettings?.({ previewExportFormat: key });
    };

    const layoutMigratedRef = useRef(false);
    useEffect(() => {
        if (!migratedFromId || !uiSettings || layoutMigratedRef.current) return;
        layoutMigratedRef.current = true;
        const legacy = activeManifest.themeToken || activeManifest.id;
        patchSessionUiSettings?.({
            layoutManifestId: activeManifest.id,
            Layout: legacy,
        });
        Alert.alert('Layout updated', `“${migratedFromId}” is no longer available. Using ${activeManifest.displayName}.`);
    }, [migratedFromId, activeManifest.id, activeManifest.displayName, activeManifest.themeToken, uiSettings, patchSessionUiSettings]);

    const toggleStripLayout = (layoutId, enabled) => {
        const order = selectableLayouts.map((l) => l.id);
        const next = toggleLayoutStripPin(layoutStripPins, layoutId, enabled, order);
        if (!next) return;
        patchSessionUiSettings?.({ layoutStripIds: next });
    };

    const changeLayout = (manifestId) => {
        const entry = findLayoutInCatalog(profileCatalog, manifestId);
        const theme =
            entry?.themeToken ||
            (entry?.engine === 'builtin_theme_v1' ? manifestId : uiSettings?.previewThemeToken || uiSettings?.Layout) ||
            'professional';
        const patch = {
            layoutManifestId: manifestId,
            previewThemeToken: theme,
        };
        if (entry?.engine === 'builtin_theme_v1') {
            patch.Layout = theme;
        }
        const nextPins = layoutStripPins.includes(manifestId) ? layoutStripPins : [...layoutStripPins, manifestId];
        patchSessionUiSettings?.({ ...patch, layoutStripIds: nextPins });
    };

    const generateHtml = () => {
        if (!resumeData) return '<html><body><h1>No Data</h1></body></html>';
        const doc = compileResume(resumeData, previewUiSettings);
        const { html } = renderLayoutFromSettings(
            doc,
            previewUiSettings,
            renderLayoutOptionsForExport({ vignetteCss: VIGNETTE_CSS, catalog: profileCatalog })
        );
        return html;
    };

    const runExport = async (formatOverride) => {
        if (previewExportBlockedByMarkup(previewShowMarkup)) {
            Alert.alert(
                'Export disabled',
                'Turn off markup view (printer icon) first. Print preview matches the PDF.'
            );
            return;
        }
        const format = formatOverride || exportFormat;
        if (!resumeData) {
            Alert.alert('No resume data', 'Load your career record before exporting.');
            return;
        }
        if (format === 'pdf') {
            await printToFile();
            return;
        }
        if (format === 'word_text') {
            await exportToWord('text');
            return;
        }
        if (format === 'word_layout' || format === 'google_docs') {
            await exportToWord('layout');
            return;
        }
        await printToFile();
    };

    const renderFooterCycleBtn = (onPress, icon, badge, active, hint) => (
        <TouchableOpacity
            onPress={onPress}
            style={[
                styles.footerCycleBtn,
                active
                    ? { backgroundColor: theme.accent, borderColor: theme.accent }
                    : { borderColor: theme.border, borderWidth: 1 },
            ]}
            accessibilityLabel={hint}
            accessibilityHint={hint}
        >
            <MaterialCommunityIcons name={icon} size={16} color={active ? '#fff' : theme.textPrimary} />
            {badge ? (
                <Text style={[styles.footerCycleLabel, { color: active ? '#fff' : theme.textPrimary }]} numberOfLines={1}>
                    {badge}
                </Text>
            ) : null}
        </TouchableOpacity>
    );

    const previewFooterTools = (
        <View
            style={[
                styles.previewToolsShell,
                footerTwoLines && styles.previewToolsShellTwoLine,
                { borderColor: theme.border, backgroundColor: theme.bgSurface },
            ]}
        >
            <TouchableOpacity
                style={[
                    styles.previewToolsIcon,
                    {
                        borderColor: isFullScreenPreview ? theme.accent : 'transparent',
                        backgroundColor: isFullScreenPreview ? theme.accent : 'transparent',
                    },
                ]}
                onPress={() => setIsFullScreenPreview(!isFullScreenPreview)}
                accessibilityLabel={isFullScreenPreview ? 'Exit full screen preview' : 'Full screen preview'}
            >
                <MaterialCommunityIcons
                    name={isFullScreenPreview ? 'fullscreen-exit' : 'crop-free'}
                    size={18}
                    color={isFullScreenPreview ? '#fff' : theme.textPrimary}
                />
            </TouchableOpacity>
            <Text style={[styles.previewToolsDivider, { color: theme.border }]}>|</Text>
            {renderFooterCycleBtn(
                () => patchSessionUiSettings?.({ previewFitMode: cyclePreviewFitMode(fitMode) }),
                previewFitModeIcon(fitMode),
                fitFooterBadge,
                true,
                previewFitCycleTooltip(fitMode)
            )}
            <TouchableOpacity
                onPress={() => {
                    if (pageMarginPreset === 'custom') {
                        Alert.alert(
                            'Custom margins',
                            'Revert to Normal margins and resume preset cycling?',
                            [
                                { text: 'Cancel', style: 'cancel' },
                                {
                                    text: 'Revert to Normal',
                                    onPress: () => patchFormatSwitches({ pageMarginPreset: 'normal' }),
                                },
                            ]
                        );
                        return;
                    }
                    patchFormatSwitches({ pageMarginPreset: cyclePageMarginPreset(pageMarginPreset) });
                }}
                style={[styles.footerCycleBtn, { borderColor: theme.border, borderWidth: 1 }]}
                accessibilityLabel={pageMarginCycleTooltip(pageMarginPreset)}
                accessibilityHint={pageMarginCycleTooltip(pageMarginPreset)}
            >
                <Text style={[styles.marginGlyph, { color: theme.textPrimary }]}>{pageMarginPresetGlyph(pageMarginPreset)}</Text>
                {marginFooterBadge ? (
                    <Text style={[styles.footerCycleLabel, { color: theme.textPrimary }]} numberOfLines={1}>
                        {marginFooterBadge}
                    </Text>
                ) : null}
            </TouchableOpacity>
            {renderFooterCycleBtn(
                () => patchSessionUiSettings?.({ previewShowMarkup: !previewShowMarkup }),
                previewMarkupModeIcon(previewShowMarkup),
                null,
                previewShowMarkup,
                previewMarkupToggleTooltip(previewShowMarkup)
            )}
            <Text style={[styles.previewToolsDivider, { color: theme.border }]}>|</Text>
            <TouchableOpacity
                style={[
                    styles.previewToolsIcon,
                    {
                        borderColor: previewMatchExport ? theme.accent : 'transparent',
                        backgroundColor: previewMatchExport ? theme.accent : 'transparent',
                    },
                ]}
                onPress={() => patchSessionUiSettings?.({ previewMatchExport: !previewMatchExport })}
                accessibilityLabel={previewMatchExport ? 'Preview matches PDF (no page frames)' : 'Show page frames in preview'}
            >
                <MaterialCommunityIcons
                    name={previewMatchExport ? 'file-pdf-box' : 'file-document-outline'}
                    size={18}
                    color={previewMatchExport ? '#fff' : theme.textPrimary}
                />
            </TouchableOpacity>
        </View>
    );

    // Background PDF Generation for Preview
    useEffect(() => {
        let isMounted = true;

        // TIER 3 (Low End / SA Budget Market intercept)
        const memoryBytes = Device.totalMemory || 0;
        const yearClass = Device.deviceYearClass || 0;
        const isLowEnd = (memoryBytes > 0 && memoryBytes < 3221225472) || (yearClass > 0 && yearClass < 2019); // < 3GB or pre-2019
        const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

        if (isExpoGo || isLowEnd) {
            // Drop back instantly to Vignette. Skip generation entirely to save overhead.
            return;
        }

        // TIER 1 Threshold (Mid-range & Up)
        const isHighEnd = memoryBytes >= 4294967296; // >= 4GB Framework to safely bridge massive Base64 strings by bypassing slow eMMC storage.

        const generateBackgroundPdf = async () => {
             setIsGeneratingPdf(true);
             try {
                const html = generateHtml();
                
                if (isHighEnd && Platform.OS !== 'web') {
                    // TIER 1: In-Memory Base64 Processing (Zero local disk IO)
                    const { base64 } = await printResume(html, 'Resume', { base64: true });
                    if (isMounted) setPreviewUri(`data:application/pdf;base64,${base64}`);
                } else {
                    // TIER 2: Fast Disk Caching (Offloads memory footprint)
                    const { uri } = await printResume(html);
                    if (isMounted) setPreviewUri(uri);
                }

             } catch (e) {
                 console.log("Background PDF generation failed", e);
             } finally {
                 if (isMounted) setIsGeneratingPdf(false);
             }
        };

        const timeout = setTimeout(generateBackgroundPdf, 400); // debounce
        return () => {
            isMounted = false;
            clearTimeout(timeout);
        }
    }, [resumeData, currentManifestId, exportFormat, uiSettings]);

    const printToFile = async () => {
        setLoading(true);
        try {
            const html = generateHtml();
            const { uri } = await printResume(html);

            const fileName = generateExportFileName(currentManifestId, 'pdf');
            const newUri = `${FileSystem.cacheDirectory}${fileName}`;

            const fileInfo = await FileSystem.getInfoAsync(newUri);
            if (fileInfo.exists) {
                await FileSystem.deleteAsync(newUri);
            }

            await FileSystem.moveAsync({
                from: uri,
                to: newUri
            });

            setExportedFileUri(newUri);
            setExportedFileName(fileName);
            setModalFormat('pdf');
            setExportModalVisible(true);

        } catch (error) {
            Alert.alert("Error", "Could not generate PDF");
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    const generatePlainText = () => {
        if (!resumeData) return "";
        return compiledResumePlainText(compileResume(resumeData, uiSettings));
    };

    const exportToWord = async (type) => {
        setLoading(true);
        try {
            const fileName = generateExportFileName(currentManifestId, type === 'text' ? 'word_text' : exportFormat);
            const fileUri = `${FileSystem.cacheDirectory}${fileName}`;
            
            let content = '';
            if (type === 'text') {
                content = generatePlainText();
            } else {
                content = `
                    <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
                    <head><meta charset='utf-8'><title>Resume</title></head>
                    <body>${generateHtml()}</body>
                    </html>
                `;
            }

            await FileSystem.writeAsStringAsync(fileUri, content);

            setExportedFileUri(fileUri);
            setExportedFileName(fileName);
            setModalFormat(type === 'text' ? 'word_text' : exportFormat);
            setExportModalVisible(true);

        } catch (error) {
            Alert.alert("Error", "Could not export document");
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    const footerClearance = isFullScreenPreview ? 0 : PIPELINE_FOOTER_BODY_CLEARANCE + Math.max(insets.bottom, 0);

    return (
        <View style={[styles.container, { backgroundColor: theme.bgDark, paddingTop: isFullScreenPreview ? 0 : Math.max(insets.top, 8) + 4 }]}>
            {/* Header Banner */}
            {!isFullScreenPreview && (
                <ResumePipelineRoadmap
                    activeStep={pipelineStep}
                    theme={theme}
                    onNavigate={(id) => {
                        if (id === 'export') {
                            navigation.setParams?.({ focusExport: true });
                            return;
                        }
                        if (id === 'preview') {
                            navigation.setParams?.({ focusExport: false });
                            return;
                        }
                        const routes: Record<string, string> = {
                            editor: 'Editor',
                            visibility: 'FieldsSelection',
                            formatting: 'Formatting',
                        };
                        if (routes[id]) navigation.navigate(routes[id]);
                    }}
                />
            )}

            {/* Unified Body Card Container */}
            <View style={[
                styles.bodyCard, 
                { backgroundColor: theme.bgSurface, borderColor: theme.border, marginBottom: footerClearance, flex: 1 },
                isFullScreenPreview && { marginHorizontal: 0, marginTop: 0, padding: 0, borderWidth: 0, borderRadius: 0 }
            ]}>
                {isFullScreenPreview && (
                    <TouchableOpacity
                        style={[styles.fullscreenExit, { backgroundColor: theme.accent, top: Math.max(insets.top, 8) }]}
                        onPress={() => setIsFullScreenPreview(false)}
                        accessibilityLabel="Exit full screen preview"
                    >
                        <MaterialCommunityIcons name="fullscreen-exit" size={22} color="#fff" />
                    </TouchableOpacity>
                )}
                {!isFullScreenPreview && (
                    <View style={styles.previewChrome}>
                        <View style={[styles.quickPickCard, { backgroundColor: theme.bgDark, borderColor: theme.border }]}>
                            <View style={styles.quickPickRow} accessibilityRole="tablist">
                                {layoutStripShortcuts.map((l) => (
                                    <TouchableOpacity
                                        key={l}
                                        onPress={() => changeLayout(l)}
                                        style={[
                                            styles.quickPickPill,
                                            {
                                                borderColor: currentManifestId === l ? theme.accent : theme.border,
                                                backgroundColor: currentManifestId === l ? theme.accent : theme.bgSurface,
                                            },
                                        ]}
                                    >
                                        <Text
                                            style={[styles.quickPickPillText, { color: currentManifestId === l ? '#fff' : theme.textPrimary }]}
                                            numberOfLines={1}
                                        >
                                            {layoutDisplayName(profileCatalog, l)}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </View>
                    </View>
                )}
                {!resumeData ? (
                    <View style={[styles.previewArea, { backgroundColor: theme.bgDark, justifyContent: 'center', alignItems: 'center' }]}>
                        <Text style={{ color: theme.textSecondary }}>Loading resume data…</Text>
                    </View>
                ) : enableScroll ? (
                <ScrollView
                    style={[styles.previewArea, { backgroundColor: theme.bgDark, borderRadius: 8 }]}
                    contentContainerStyle={{ alignItems: 'center', paddingBottom: 12, paddingTop: 8 }}
                    nestedScrollEnabled
                >
                    <View style={{ width: '100%', height: previewHostHeight }}>
                    <SmartPreviewer
                        key={previewViewerKey}
                        data={resumeData}
                        layout={vignetteTheme}
                        exportFormat={exportFormat}
                        pdfUri={null}
                        isGenerating={false}
                        fitMode={fitMode}
                        enableScroll={false}
                        uiSettings={uiSettings}
                        layoutEngine={activeManifest.engine}
                        manifestPreviewHtml={manifestPreviewHtml}
                        layoutManifestId={currentManifestId}
                        previewViewportHeight={previewHostHeight}
                    />
                    </View>
                </ScrollView>
                ) : (
                <View style={[styles.previewArea, { backgroundColor: theme.bgDark, borderRadius: 8, height: previewHostHeight }]}>
                    <SmartPreviewer
                        key={previewViewerKey}
                        data={resumeData}
                        layout={vignetteTheme}
                        exportFormat={exportFormat}
                        pdfUri={null}
                        isGenerating={false}
                        fitMode={fitMode}
                        enableScroll={enableScroll}
                        uiSettings={uiSettings}
                        layoutEngine={activeManifest.engine}
                        manifestPreviewHtml={manifestPreviewHtml}
                        layoutManifestId={currentManifestId}
                        previewViewportHeight={previewHostHeight}
                    />
                </View>
                )}

                {!isFullScreenPreview && (
                    <View
                        style={[
                            styles.exportSection,
                            styles.previewChrome,
                            exportFocus && { borderWidth: 2, borderColor: theme.accent, borderRadius: 10, padding: 6 },
                        ]}
                    >
                        <View style={styles.exportIconRow}>
                            <View style={styles.exportIconGroup}>
                            {MOBILE_EXPORT_FORMAT_OPTIONS.map((f) => (
                                <TouchableOpacity
                                    key={f.key}
                                    onPress={() => pickExportFormat(f.key)}
                                    style={[
                                        styles.exportIconBtn,
                                        f.key === 'pdf' && styles.exportIconBtnPdf,
                                        {
                                            borderColor: exportFormat === f.key ? theme.accent : theme.border,
                                            backgroundColor: exportFormat === f.key ? theme.accent : theme.bgDark,
                                        },
                                    ]}
                                    accessibilityLabel={f.label}
                                >
                                    {f.kind === 'text' ? (
                                        <Text style={{ fontSize: 9, fontWeight: '800', color: exportFormat === f.key ? '#fff' : theme.textPrimary }}>{f.text}</Text>
                                    ) : (
                                        <MaterialCommunityIcons
                                            name={f.icon}
                                            size={17}
                                            color={exportFormat === f.key ? '#fff' : theme.textPrimary}
                                        />
                                    )}
                                </TouchableOpacity>
                            ))}
                            </View>
                        </View>
                    </View>
                )}
            </View>

            {!isFullScreenPreview && (
                <ResumePipelineFooter
                    step={pipelineStep}
                    navigation={navigation}
                    theme={theme}
                    insets={insets}
                    rightTools={previewFooterTools}
                    onSettingsPress={() => setIsSettingsOpen(true)}
                    onExportFocus={() => navigation.setParams?.({ focusExport: true })}
                    onPreviewFocus={() => navigation.setParams?.({ focusExport: false })}
                    onExportDocument={() => runExport()}
                />
            )}

            {/* Viewer Settings Modal */}
            <Portal>
                <Modal
                    visible={isSettingsOpen}
                    onDismiss={() => setIsSettingsOpen(false)}
                    style={styles.modalBackdrop}
                    contentContainerStyle={[styles.modalContainerCentered, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
                >
                    <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                    <Text style={{ fontSize: 16, fontWeight: 'bold', color: theme.textPrimary, marginBottom: 4 }}>Preview Settings</Text>
                    <Text style={{ fontSize: 11, color: theme.textSecondary, marginBottom: 12 }}>
                        Preview and export share print margins. Tap a section header to expand.
                    </Text>

                    <TouchableOpacity onPress={() => toggleSettingsSection('layout')} style={[styles.settingsSectionHead, { borderColor: theme.border }]}>
                        <Text style={{ color: theme.textPrimary, fontWeight: '700', fontSize: 13 }}>Layout &amp; strip {settingsSections.layout ? '▴' : '▾'}</Text>
                    </TouchableOpacity>
                    {settingsSections.layout && (
                        <View style={{ marginBottom: 10 }}>
                            <Button mode="outlined" icon="flask" onPress={() => { setIsSettingsOpen(false); navigation.navigate('LayoutLab'); }} style={{ marginBottom: 10, borderRadius: 10 }}>Open Layout Lab</Button>
                            {selectableLayouts.map((entry) => (
                                <View key={`pin-${entry.id}`} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                                    <Text style={{ color: theme.textSecondary, fontSize: 12 }}>{entry.displayName}</Text>
                                    <Switch value={layoutStripPins.includes(entry.id)} onValueChange={(on) => toggleStripLayout(entry.id, on)} disabled={layoutStripPins.includes(entry.id) && layoutStripPins.length === 1} color={theme.accent} />
                                </View>
                            ))}
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
                                {selectableLayouts.map((entry) => (
                                    <TouchableOpacity key={entry.id} onPress={() => changeLayout(entry.id)} style={{ marginRight: 8 }}>
                                        <Card style={[styles.layoutCard, { backgroundColor: theme.bgDark, borderColor: currentManifestId === entry.id ? theme.accent : theme.border }]}>
                                            <Card.Content style={styles.cardContent}>
                                                <Text style={[styles.layoutText, { color: currentManifestId === entry.id ? theme.accent : theme.textPrimary }]}>{entry.displayName}</Text>
                                            </Card.Content>
                                        </Card>
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>
                        </View>
                    )}

                    <TouchableOpacity onPress={() => toggleSettingsSection('margins')} style={[styles.settingsSectionHead, { borderColor: theme.border }]}>
                        <Text style={{ color: theme.textPrimary, fontWeight: '700', fontSize: 13 }}>Page margins {settingsSections.margins ? '▴' : '▾'}</Text>
                    </TouchableOpacity>
                    {settingsSections.margins && (
                        <View style={{ marginBottom: 10 }}>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                {['narrow', 'normal', 'wide', 'custom'].map((p) => (
                                    <TouchableOpacity key={p} onPress={() => {
                                        const patch = { pageMarginPreset: p };
                                        if (p === 'custom') {
                                            patch.pageMarginTop = DEFAULT_PAGE_MARGIN_PX.top;
                                            patch.pageMarginRight = DEFAULT_PAGE_MARGIN_PX.right;
                                            patch.pageMarginBottom = DEFAULT_PAGE_MARGIN_PX.bottom;
                                            patch.pageMarginLeft = DEFAULT_PAGE_MARGIN_PX.left;
                                        }
                                        patchFormatSwitches(patch);
                                    }} style={[styles.modalFitPill, { backgroundColor: pageMarginPreset === p ? theme.accent : theme.bgDark, borderColor: theme.border }]}>
                                        <Text style={{ color: pageMarginPreset === p ? '#fff' : theme.textPrimary, fontSize: 10, fontWeight: 'bold' }}>{p === 'normal' ? 'Normal' : p.charAt(0).toUpperCase() + p.slice(1)}</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                            {pageMarginPreset === 'custom' && (
                                <>
                                    <View style={[styles.modalRow, { marginBottom: 8 }]}>
                                        <Text style={{ color: theme.textPrimary, fontSize: 12 }}>All sides together</Text>
                                        <Switch value={pageMarginLinkSides} onValueChange={(v) => patchFormatSwitches({ pageMarginLinkSides: v })} color={theme.accent} />
                                    </View>
                                    {pageMarginLinkSides ? (
                                        <View style={styles.marginSpinnerRow}>
                                            <Text style={{ color: theme.textSecondary, fontSize: 12, width: 72 }}>All sides</Text>
                                            <TouchableOpacity onPress={() => adjustPageMarginDelta('all', -4)} style={[styles.marginSpinBtn, { borderColor: theme.border }]}><Text style={{ fontWeight: '800', color: theme.textPrimary }}>−</Text></TouchableOpacity>
                                            <Text style={{ color: theme.textPrimary, minWidth: 28, textAlign: 'center' }}>{pageMarginSides.top}</Text>
                                            <TouchableOpacity onPress={() => adjustPageMarginDelta('all', 4)} style={[styles.marginSpinBtn, { borderColor: theme.border }]}><Text style={{ fontWeight: '800', color: theme.textPrimary }}>+</Text></TouchableOpacity>
                                        </View>
                                    ) : ['top', 'right', 'bottom', 'left'].map((side) => (
                                        <View key={side} style={styles.marginSpinnerRow}>
                                            <Text style={{ color: theme.textSecondary, fontSize: 12, width: 52, textTransform: 'capitalize' }}>{side}</Text>
                                            <TouchableOpacity onPress={() => adjustPageMarginDelta(side, -4)} style={[styles.marginSpinBtn, { borderColor: theme.border }]}><Text style={{ fontWeight: '800', color: theme.textPrimary }}>−</Text></TouchableOpacity>
                                            <Text style={{ color: theme.textPrimary, minWidth: 28, textAlign: 'center' }}>{pageMarginSides[side]}</Text>
                                            <TouchableOpacity onPress={() => adjustPageMarginDelta(side, 4)} style={[styles.marginSpinBtn, { borderColor: theme.border }]}><Text style={{ fontWeight: '800', color: theme.textPrimary }}>+</Text></TouchableOpacity>
                                        </View>
                                    ))}
                                </>
                            )}
                        </View>
                    )}

                    <TouchableOpacity onPress={() => toggleSettingsSection('viewer')} style={[styles.settingsSectionHead, { borderColor: theme.border }]}>
                        <Text style={{ color: theme.textPrimary, fontWeight: '700', fontSize: 13 }}>Viewer &amp; preview {settingsSections.viewer ? '▴' : '▾'}</Text>
                    </TouchableOpacity>
                    {settingsSections.viewer && (
                        <View style={{ marginBottom: 10 }}>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                                {[{ mode: 'a4', label: 'A4' }, { mode: 'page', label: '1-PAGE' }, { mode: 'width', label: 'WIDTH' }].map((m) => (
                                    <TouchableOpacity key={m.mode} onPress={() => patchSessionUiSettings?.({ previewFitMode: m.mode })} style={[styles.modalFitPill, { backgroundColor: fitMode === m.mode ? theme.accent : theme.bgDark, borderColor: theme.border }]}>
                                        <Text style={{ color: fitMode === m.mode ? '#fff' : theme.textPrimary, fontSize: 10, fontWeight: 'bold' }}>{m.label}</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                            <View style={styles.modalRow}><Text style={{ color: theme.textPrimary, fontSize: 12 }}>Match PDF export</Text><Switch value={previewMatchExport} onValueChange={() => patchSessionUiSettings?.({ previewMatchExport: !previewMatchExport })} color={theme.accent} /></View>
                            <View style={styles.modalRow}><Text style={{ color: theme.textPrimary, fontSize: 12 }}>Full canvas</Text><Switch value={isFullScreenPreview} onValueChange={setIsFullScreenPreview} color={theme.accent} /></View>
                            <View style={styles.modalRow}><Text style={{ color: theme.textPrimary, fontSize: 12 }}>Page scrolling</Text><Switch value={enableScroll} onValueChange={setEnableScroll} color={theme.accent} /></View>
                            <View style={styles.modalRow}><Text style={{ color: theme.textPrimary, fontSize: 12 }}>Formatting marks</Text><Switch value={previewShowMarkup} onValueChange={(v) => patchSessionUiSettings?.({ previewShowMarkup: v })} color={theme.accent} /></View>
                        </View>
                    )}

                    <TouchableOpacity onPress={() => toggleSettingsSection('footer')} style={[styles.settingsSectionHead, { borderColor: theme.border }]}>
                        <Text style={{ color: theme.textPrimary, fontWeight: '700', fontSize: 13 }}>Footer toolbar {settingsSections.footer ? '▴' : '▾'}</Text>
                    </TouchableOpacity>
                    {settingsSections.footer && (
                        <View style={{ marginBottom: 10 }}>
                            {PREVIEW_FOOTER_LABEL_MODES.map((m) => (
                                <TouchableOpacity key={m} onPress={() => patchSessionUiSettings?.({ previewFooterLabelMode: m })} style={[styles.modalFitPill, { marginBottom: 6, alignSelf: 'flex-start', backgroundColor: footerLabelMode === m ? theme.accent : theme.bgDark, borderColor: theme.border }]}>
                                    <Text style={{ color: footerLabelMode === m ? '#fff' : theme.textPrimary, fontSize: 10, fontWeight: 'bold' }}>{m}</Text>
                                </TouchableOpacity>
                            ))}
                            <View style={styles.modalRow}><Text style={{ color: theme.textPrimary, fontSize: 12 }}>Two-line footer</Text><Switch value={footerTwoLines} onValueChange={(v) => patchSessionUiSettings?.({ previewFooterTwoLines: v })} color={theme.accent} /></View>
                        </View>
                    )}

                    <Button mode="contained" onPress={() => setIsSettingsOpen(false)} style={{ marginTop: 20, backgroundColor: theme.accent, borderRadius: 16 }}>
                        Close Settings
                    </Button>
                    </ScrollView>
                </Modal>
            </Portal>

            {/* In-App Direct Export Action Modal */}
            <ExportActionModal
                visible={exportModalVisible}
                onDismiss={() => setExportModalVisible(false)}
                fileUri={exportedFileUri}
                fileName={exportedFileName}
                exportFormat={modalFormat}
                moduleDomain="Resumes"
                rawTextContent={generatePlainText()}
            />
        </View>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, minHeight: 0 },
    headerBanner: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10, borderBottomWidth: 1 },
    headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    navBtn: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    subtitleCentered: { textAlign: 'center', fontSize: 11, marginTop: 4 },
    themeBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
    bodyCard: {
        flex: 1,
        marginHorizontal: 8,
        marginTop: 8,
        marginBottom: PIPELINE_FOOTER_BODY_CLEARANCE,
        borderRadius: 16,
        borderWidth: 1,
        overflow: 'hidden',
        padding: 4,
        flexDirection: 'column',
        minHeight: 0,
    },
    previewChrome: { flexShrink: 0 },
    topContainer: { paddingHorizontal: 4, paddingTop: 4, paddingBottom: 4 },
    sectionTitle: { fontSize: 11, fontWeight: 'bold', marginBottom: 4, textTransform: 'uppercase' },
    layoutScroll: { paddingBottom: 4 },
    layoutCard: { marginRight: 8, borderWidth: 1.5, borderRadius: 8 },
    cardContent: { paddingVertical: 6, paddingHorizontal: 12 },
    layoutText: { fontWeight: 'bold', fontSize: 12 },
    toolbarRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, borderWidth: 1, marginVertical: 4 },
    toolbarControls: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    fitPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, borderWidth: 1 },
    fitPillText: { fontSize: 10, fontWeight: 'bold' },
    toolbarIconBtn: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    previewArea: {
        flex: 1,
        minHeight: 120,
        marginVertical: 2,
        overflow: 'hidden',
        alignSelf: 'stretch',
    },
    quickPickCard: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 4, paddingVertical: 4, marginBottom: 4 },
    quickPickRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    quickPickPill: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: 6, paddingVertical: 4, paddingHorizontal: 4, alignItems: 'center' },
    quickPickPillText: { fontSize: 9, fontWeight: '700' },
    exportSection: { paddingHorizontal: 0, paddingTop: 2, paddingBottom: 2 },
    exportIconRow: { width: '100%', alignItems: 'center' },
    exportIconGroup: {
        width: '70%',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    exportIconBtn: {
        width: 28,
        height: 28,
        borderWidth: 1,
        borderRadius: 6,
        padding: 0,
        alignItems: 'center',
        justifyContent: 'center',
    },
    exportIconBtnPdf: { width: undefined, minWidth: 28, paddingHorizontal: 4 },
    previewToolsShell: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'nowrap',
        maxWidth: 200,
        borderWidth: 1.5,
        borderRadius: 10,
        paddingHorizontal: 4,
        paddingVertical: 2,
        gap: 2,
    },
    previewToolsShellTwoLine: {
        flexWrap: 'wrap',
        maxWidth: 168,
        justifyContent: 'center',
    },
    settingsSectionHead: {
        borderTopWidth: 1,
        paddingVertical: 10,
        marginTop: 4,
    },
    previewToolsDivider: { fontSize: 12, fontWeight: '300', marginHorizontal: 2, opacity: 0.7 },
    previewToolsIcon: {
        width: 34,
        height: 34,
        borderRadius: 8,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    fullscreenExit: {
        position: 'absolute',
        right: 10,
        zIndex: 20,
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        elevation: 6,
    },
    footerCard: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, borderTopWidth: 1.5, zIndex: 100, elevation: 10 },
    footerCenterGroup: { flexDirection: 'row', alignItems: 'center' },
    footerIconBtn: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    footerMiniPill: { minWidth: 30, height: 28, paddingHorizontal: 6, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    modalContainer: { padding: 20, margin: 20, borderRadius: 16, borderWidth: 1 },
    modalBackdrop: { backgroundColor: 'rgba(15, 23, 42, 0.42)', justifyContent: 'center', margin: 0 },
    modalContainerCentered: {
        alignSelf: 'center',
        width: '90%',
        maxWidth: 400,
        maxHeight: '72%',
        marginHorizontal: 16,
        padding: 16,
        borderRadius: 16,
        borderWidth: 1,
    },
    footerCycleBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
        paddingHorizontal: 5,
        paddingVertical: 3,
        borderRadius: 8,
        minHeight: 28,
    },
    footerCycleLabel: { fontSize: 8, fontWeight: '800', color: '#fff' },
    marginGlyph: { fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize: 9, fontWeight: '800', letterSpacing: -0.5 },
    marginSpinnerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 8, marginBottom: 6 },
    marginSpinBtn: {
        width: 32,
        height: 32,
        borderRadius: 8,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    modalFitPill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1 }
});

export default PreviewScreen;
