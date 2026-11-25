import React, { useContext, useState } from 'react';
import { View, StyleSheet, Alert, TouchableOpacity } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { Button, Card, IconButton, Divider, Text, Switch } from 'react-native-paper';
import { ThemedTextInput as TextInput } from './common/ThemedTextInput';
import { ThemedDropdown as Dropdown } from './common/ThemedDropdown';
import { DatePickerField } from './common/DatePickerField';
import { ResumeContext } from '../context/ResumeContext';
import { useThemeContext } from '../context/ThemeContext';
import { ProfessionalCertItem, TechCertItem, RegulatoryCertItem, TertiaryEducationItem, ArtisanalCertItem } from '../types/resume';
import { appendComposite, createKeyModuleItem, namedItemsFromAny, removeComposite, matricExamDate, EDUCATION_SECTIONS, CERTIFICATION_TYPES, educationSection, certificationType } from '@jobready/core';

interface EducationProps {
    isEditMode?: boolean;
}

const SUBJECTS_STREAMS = [
    { label: 'General / Standard', value: 'General' },
    { label: 'Maths & Science', value: 'Maths & Science' },
    { label: 'Maths & Accounting / Commercial', value: 'Maths & Accounting' },
    { label: 'Accounting & Commerce', value: 'Accounting & Commerce' },
    { label: 'History & Geography / Humanities', value: 'History & Geography' },
    { label: 'Biology & Life Sciences', value: 'Biology & Life Sciences' },
    { label: 'Consumer Studies / Hospitality', value: 'Consumer Studies' },
    { label: 'Technical / Engineering', value: 'Technical' }
];

const SA_TRADES = [
    { label: 'Electrician (Red Seal / Trade Test)', value: 'Electrician' },
    { label: 'Boilermaker', value: 'Boilermaker' },
    { label: 'Welder', value: 'Welder' },
    { label: 'Plumber', value: 'Plumber' },
    { label: 'Fitter & Turner', value: 'Fitter & Turner' },
    { label: 'Mechanical Fitter', value: 'Mechanical Fitter' },
    { label: 'Millwright', value: 'Millwright' },
    { label: 'Motor Mechanic (Automotive)', value: 'Motor Mechanic' },
    { label: 'Diesel Mechanic', value: 'Diesel Mechanic' },
    { label: 'Auto Electrician', value: 'Auto Electrician' },
    { label: 'Carpenter & Joiner', value: 'Carpenter & Joiner' },
    { label: 'Bricklayer / Mason', value: 'Bricklayer' },
    { label: 'Toolmaker', value: 'Toolmaker' },
    { label: 'Rigger / Rigging', value: 'Rigger' },
    { label: 'Instrument Mechanician', value: 'Instrument Mechanician' },
    { label: 'Panelbeater / Spraypainter', value: 'Panelbeater' },
    { label: 'Refrigeration & Air Conditioning', value: 'Refrigeration & Air Conditioning' },
    { label: 'Other Trade / Artisanal', value: 'Other' }
];

const SA_TRADE_CENTRES = [
    { label: 'INDLELA (Olifantsfontein National Trade Test Centre)', value: 'INDLELA' },
    { label: 'merSETA Accredited Centre', value: 'merSETA' },
    { label: 'CETA (Construction SETA) Accredited Centre', value: 'CETA' },
    { label: 'EWSETA (Energy & Water SETA)', value: 'EWSETA' },
    { label: 'CHIETA (Chemical Industries SETA)', value: 'CHIETA' },
    { label: 'TETA (Transport Education SETA)', value: 'TETA' },
    { label: 'MQA (Mining Qualifications Authority)', value: 'MQA' },
    { label: 'NAMB (National Artisan Moderation Body)', value: 'NAMB' },
    { label: 'QCTO Accredited Assessment Centre', value: 'QCTO' },
    { label: 'TVET College Trade Test Centre', value: 'TVET College' },
    { label: 'Other Accredited Centre', value: 'Other' }
];

const Education: React.FC<EducationProps> = ({ isEditMode = true }) => {
    const { resumeData, updateResumeData } = useContext(ResumeContext) as any;
    const { theme } = useThemeContext();
    
    // Level 1 category expand states
    const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({
        highschool: false,
        tertiary: false,
        shortCourses: false,
        certifications: true,
        artisanal: false,
        it: false,
        professional: false,
        technical: false,
        regulatory: false
    });

    // Level 2 sub-item expand states
    const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>({});

    if (!resumeData || !updateResumeData) {
        return (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, backgroundColor: theme.bgDark }}>
                <Text style={{ color: theme.textSecondary }}>Loading Education details...</Text>
            </View>
        );
    }

    const education = resumeData.education || {};
    const highschool = education.highschool || {};
    const tertiary: TertiaryEducationItem[] = education.tertiary || [];
    const shortCourses: any[] = education.shortCourses || [];
    const artisanalCerts: ArtisanalCertItem[] = education.artisanalCertifications || [];
    const itCerts: any[] = education.itCertifications || [];
    const profCerts: ProfessionalCertItem[] = education.professionalCertifications || [];
    const techCerts: TechCertItem[] = education.technicalCertifications || [];
    const regCerts: RegulatoryCertItem[] = education.regulatoryCertifications || [];

    const toggleCategory = (cat: string) => {
        setExpandedCategories(prev => ({ ...prev, [cat]: !prev[cat] }));
    };

    const toggleItem = (itemId: string) => {
        setExpandedItems(prev => ({ ...prev, [itemId]: !prev[itemId] }));
    };

    const getCsvSummary = (items: any[], nameKey: string) => {
        const names = items.map(i => (i[nameKey] || '').trim()).filter(Boolean);
        if (names.length === 0) return 'No items added';
        const joined = names.join(', ');
        return joined.length > 70 ? `${joined.substring(0, 67)}...` : joined;
    };

    // --- High School ---
    const updateHighSchool = (key: string, value: any) => {
        if (!isEditMode) return;
        const stored = key === 'Year Completed' ? matricExamDate(value) : value;
        const newEdu = { ...education, highschool: { ...highschool, [key]: stored } };
        updateResumeData({ ...resumeData, education: newEdu });
    };

    // --- Tertiary ---
    const addTertiary = () => {
        if (!isEditMode) return;
        if (tertiary.some(t => !t["Qualification Name"]?.trim() && !t.Institution?.trim())) {
            Alert.alert("Incomplete Qualification", "Please complete the existing tertiary qualification before adding a new one.");
            return;
        }
        const itemId = `edu_tertiary_${Date.now()}_${tertiary.length + 1}`;
        const newQual: TertiaryEducationItem = {
            id: itemId,
            "Institution": "", "Qualification Name": "", "NQF Level": "", "Year": "", Completed: true, "Key Modules": [], visible: true
        };
        updateResumeData({ ...resumeData, education: { ...education, tertiary: [...tertiary, newQual] } });
        setExpandedCategories(prev => ({ ...prev, tertiary: true }));
        setExpandedItems(prev => ({ ...prev, [itemId]: true }));
    };

    const removeTertiary = (index: number) => {
        if (!isEditMode) return;
        Alert.alert("Remove Qualification", "Are you sure?", [
            { text: "Cancel", style: "cancel" },
            {
                text: "Remove", style: "destructive",
                onPress: () => {
                    const newList = [...tertiary];
                    newList.splice(index, 1);
                    updateResumeData({ ...resumeData, education: { ...education, tertiary: newList } });
                }
            }
        ]);
    };

    const updateTertiary = (index: number, key: string, value: any) => {
        if (!isEditMode) return;
        const newList = [...tertiary];
        if (key === 'Year' || key === 'date_obtained') {
            newList[index] = { ...newList[index], Year: value, date_obtained: value, dateObtained: value };
        } else {
            newList[index] = { ...newList[index], [key]: value };
        }
        updateResumeData({ ...resumeData, education: { ...education, tertiary: newList } });
    };

    const getKeyModules = (qual: TertiaryEducationItem, index: number) => {
        return namedItemsFromAny(qual["Key Modules"], `mod_${qual.id || index}`);
    };

    const addKeyModule = (index: number) => {
        if (!isEditMode) return;
        const modules = getKeyModules(tertiary[index], index);
        updateTertiary(index, 'Key Modules', appendComposite(modules, createKeyModuleItem()));
    };

    const updateKeyModule = (index: number, modIdx: number, text: string) => {
        if (!isEditMode) return;
        const modules = [...getKeyModules(tertiary[index], index)];
        modules[modIdx] = { ...modules[modIdx], name: text, text };
        updateTertiary(index, 'Key Modules', modules);
    };

    const removeKeyModule = (index: number, modIdx: number) => {
        if (!isEditMode) return;
        updateTertiary(index, 'Key Modules', removeComposite(getKeyModules(tertiary[index], index), modIdx));
    };

    // --- Artisanal / Trade Test / Red Seal ---
    const addArtisanalCert = () => {
        if (!isEditMode) return;
        if (artisanalCerts.some(c => !c.trade?.trim() && !c.name?.trim())) {
            Alert.alert("Incomplete Trade Qualification", "Please complete the existing trade qualification before adding a new one.");
            return;
        }
        const itemId = `edu_art_${Date.now()}_${artisanalCerts.length + 1}`;
        const newCert: ArtisanalCertItem = {
            id: itemId,
            name: '',
            trade: '',
            issuingBodyOrSeta: '',
            contractOrCertificateNumber: '',
            yearObtained: '',
            date_obtained: '',
            visible: true
        };
        updateResumeData({ ...resumeData, education: { ...education, artisanalCertifications: [...artisanalCerts, newCert] } });
        setExpandedCategories(prev => ({ ...prev, artisanal: true }));
        setExpandedItems(prev => ({ ...prev, [itemId]: true }));
    };

    const removeArtisanalCert = (index: number) => {
        if (!isEditMode) return;
        Alert.alert("Remove Artisanal Qualification", "Are you sure?", [
            { text: "Cancel", style: "cancel" },
            {
                text: "Remove", style: "destructive",
                onPress: () => {
                    const newList = [...artisanalCerts];
                    newList.splice(index, 1);
                    updateResumeData({ ...resumeData, education: { ...education, artisanalCertifications: newList } });
                }
            }
        ]);
    };

    const updateArtisanalCert = (index: number, key: string, value: any) => {
        if (!isEditMode) return;
        const newList = [...artisanalCerts];
        if (key === 'yearObtained' || key === 'date_obtained') {
            newList[index] = { ...newList[index], yearObtained: value, date_obtained: value, dateObtained: value };
        } else {
            newList[index] = { ...newList[index], [key]: value };
        }
        updateResumeData({ ...resumeData, education: { ...education, artisanalCertifications: newList } });
    };

    // --- Professional Certifications ---
    const addProfCert = () => {
        if (!isEditMode) return;
        if (profCerts.some(c => !c.name?.trim() && !c.institution?.trim())) {
            Alert.alert("Incomplete Certification", "Please complete the existing professional certification before adding a new one.");
            return;
        }
        const itemId = `edu_prof_${Date.now()}_${profCerts.length + 1}`;
        const newCert: ProfessionalCertItem = {
            id: itemId, name: '', institution: '', yearObtained: '', date_obtained: '', certNumber: '', visible: true
        };
        updateResumeData({ ...resumeData, education: { ...education, professionalCertifications: [...profCerts, newCert] } });
        setExpandedCategories(prev => ({ ...prev, professional: true }));
        setExpandedItems(prev => ({ ...prev, [itemId]: true }));
    };

    const removeProfCert = (index: number) => {
        if (!isEditMode) return;
        Alert.alert("Remove Certification", "Are you sure?", [
            { text: "Cancel", style: "cancel" },
            {
                text: "Remove", style: "destructive",
                onPress: () => {
                    const newList = [...profCerts];
                    newList.splice(index, 1);
                    updateResumeData({ ...resumeData, education: { ...education, professionalCertifications: newList } });
                }
            }
        ]);
    };

    const updateProfCert = (index: number, key: string, value: any) => {
        if (!isEditMode) return;
        const newList = [...profCerts];
        if (key === 'yearObtained' || key === 'date_obtained') {
            newList[index] = { ...newList[index], yearObtained: value, date_obtained: value, dateObtained: value };
        } else if (key === 'expiryYear' || key === 'expiry_date') {
            newList[index] = { ...newList[index], expiryYear: value, expiry_date: value, expiryDate: value };
        } else {
            newList[index] = { ...newList[index], [key]: value };
        }
        updateResumeData({ ...resumeData, education: { ...education, professionalCertifications: newList } });
    };

    // --- Technical Certifications ---
    const addTechCert = () => {
        if (!isEditMode) return;
        if (techCerts.some(c => !c.name?.trim() && !c.provider?.trim())) {
            Alert.alert("Incomplete Certification", "Please complete the existing technical certification before adding a new one.");
            return;
        }
        const itemId = `edu_tech_${Date.now()}_${techCerts.length + 1}`;
        const newCert: TechCertItem = {
            id: itemId, name: '', provider: '', yearObtained: '', date_obtained: '', certNumber: '', visible: true
        };
        updateResumeData({ ...resumeData, education: { ...education, technicalCertifications: [...techCerts, newCert] } });
        setExpandedCategories(prev => ({ ...prev, technical: true }));
        setExpandedItems(prev => ({ ...prev, [itemId]: true }));
    };

    const removeTechCert = (index: number) => {
        if (!isEditMode) return;
        Alert.alert("Remove Technical Certification", "Are you sure?", [
            { text: "Cancel", style: "cancel" },
            {
                text: "Remove", style: "destructive",
                onPress: () => {
                    const newList = [...techCerts];
                    newList.splice(index, 1);
                    updateResumeData({ ...resumeData, education: { ...education, technicalCertifications: newList } });
                }
            }
        ]);
    };

    const updateTechCert = (index: number, key: string, value: any) => {
        if (!isEditMode) return;
        const newList = [...techCerts];
        if (key === 'yearObtained' || key === 'date_obtained') {
            newList[index] = { ...newList[index], yearObtained: value, date_obtained: value, dateObtained: value };
        } else {
            newList[index] = { ...newList[index], [key]: value };
        }
        updateResumeData({ ...resumeData, education: { ...education, technicalCertifications: newList } });
    };

    // --- Regulatory Certifications ---
    const addRegCert = () => {
        if (!isEditMode) return;
        if (regCerts.some(c => !c.name?.trim() && !c.issuingBody?.trim())) {
            Alert.alert("Incomplete Certification", "Please complete the existing regulatory certification before adding a new one.");
            return;
        }
        const itemId = `edu_reg_${Date.now()}_${regCerts.length + 1}`;
        const newCert: RegulatoryCertItem = {
            id: itemId, name: '', issuingBody: '', licenseNumber: '', yearObtained: '', date_obtained: '', expiryYear: '', expiry_date: '', visible: true
        };
        updateResumeData({ ...resumeData, education: { ...education, regulatoryCertifications: [...regCerts, newCert] } });
        setExpandedCategories(prev => ({ ...prev, regulatory: true }));
        setExpandedItems(prev => ({ ...prev, [itemId]: true }));
    };

    const removeRegCert = (index: number) => {
        if (!isEditMode) return;
        Alert.alert("Remove Regulatory Certification", "Are you sure?", [
            { text: "Cancel", style: "cancel" },
            {
                text: "Remove", style: "destructive",
                onPress: () => {
                    const newList = [...regCerts];
                    newList.splice(index, 1);
                    updateResumeData({ ...resumeData, education: { ...education, regulatoryCertifications: newList } });
                }
            }
        ]);
    };

    const updateRegCert = (index: number, key: string, value: any) => {
        if (!isEditMode) return;
        const newList = [...regCerts];
        if (key === 'yearObtained' || key === 'date_obtained') {
            newList[index] = { ...newList[index], yearObtained: value, date_obtained: value, dateObtained: value };
        } else if (key === 'expiryYear' || key === 'expiry_date') {
            newList[index] = { ...newList[index], expiryYear: value, expiry_date: value, expiryDate: value };
        } else {
            newList[index] = { ...newList[index], [key]: value };
        }
        updateResumeData({ ...resumeData, education: { ...education, regulatoryCertifications: newList } });
    };

    const addShortCourse = () => {
        if (!isEditMode) return;
        const itemId = `edu_short_${Date.now()}_${shortCourses.length + 1}`;
        updateResumeData({ ...resumeData, education: { ...education, shortCourses: [...shortCourses, { id: itemId, name: '', provider: '', duration: '', dateCompleted: '', visible: true }] } });
        setExpandedCategories(prev => ({ ...prev, shortCourses: true }));
        setExpandedItems(prev => ({ ...prev, [itemId]: true }));
    };
    const updateShortCourse = (index: number, key: string, value: any) => {
        if (!isEditMode) return;
        const newList = [...shortCourses];
        newList[index] = { ...newList[index], [key]: value };
        updateResumeData({ ...resumeData, education: { ...education, shortCourses: newList } });
    };
    const removeShortCourse = (index: number) => {
        if (!isEditMode) return;
        const newList = [...shortCourses];
        newList.splice(index, 1);
        updateResumeData({ ...resumeData, education: { ...education, shortCourses: newList } });
    };
    const addItCert = () => {
        if (!isEditMode) return;
        const itemId = `edu_it_${Date.now()}_${itCerts.length + 1}`;
        updateResumeData({ ...resumeData, education: { ...education, itCertifications: [...itCerts, { id: itemId, name: '', provider: '', yearObtained: '', certNumber: '', visible: true }] } });
        setExpandedCategories(prev => ({ ...prev, it: true, certifications: true }));
        setExpandedItems(prev => ({ ...prev, [itemId]: true }));
    };
    const updateItCert = (index: number, key: string, value: any) => {
        if (!isEditMode) return;
        const newList = [...itCerts];
        newList[index] = { ...newList[index], [key]: value };
        updateResumeData({ ...resumeData, education: { ...education, itCertifications: newList } });
    };
    const removeItCert = (index: number) => {
        if (!isEditMode) return;
        const newList = [...itCerts];
        newList.splice(index, 1);
        updateResumeData({ ...resumeData, education: { ...education, itCertifications: newList } });
    };

    return (
        <KeyboardAwareScrollView
            style={[styles.container, { backgroundColor: theme.bgDark }]}
            enableOnAndroid={true}
            extraScrollHeight={100}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ padding: 6, paddingTop: 4, paddingBottom: 120, flexGrow: 1 }}
            accessibilityLabel={EDUCATION_SECTIONS.map((section) => section.title).join(', ')}
        >
            {/* Category 1: High School */}
            <Card style={[styles.card, { backgroundColor: theme.bgSurface, borderColor: theme.border, borderWidth: 1 }]}>
                <Card.Title
                    title={`🏫 ${educationSection('highschool')?.title}`}
                    subtitle={highschool["Province Department"] ? `${highschool["Province Department"]} (${highschool["Year Completed"] || ''})` : 'No high school added'}
                    subtitleNumberOfLines={2}
                    titleStyle={[styles.catTitle, { color: theme.textPrimary }]}
                    subtitleStyle={[styles.catSubtitle, { color: theme.textSecondary }]}
                    left={(props) => <IconButton {...props} icon="school" iconColor={theme.accent} />}
                    right={(props) => (
                        <IconButton
                            {...props}
                            iconColor={theme.textSecondary}
                            icon={expandedCategories.highschool ? "chevron-up" : "chevron-down"}
                            onPress={() => toggleCategory('highschool')}
                        />
                    )}
                />
                {expandedCategories.highschool && (
                    <Card.Content>
                        <Divider style={{ marginBottom: 10, backgroundColor: theme.border }} />
                        <TextInput
                            label="School Name / Province"
                            value={highschool["Province Department"] || ''}
                            onChangeText={(text) => updateHighSchool("Province Department", text)}
                            style={styles.input}
                            editable={isEditMode}
                        />
                        <Text style={[styles.label, { color: theme.textSecondary }]}>Subjects Stream</Text>
                        <Dropdown
                            style={styles.dropdown}
                            dropdownPosition="auto"
                            data={SUBJECTS_STREAMS}
                            labelField="label"
                            valueField="value"
                            placeholder="Select Subjects Stream"
                            value={highschool["Subjects Stream"] || null}
                            onChange={item => updateHighSchool("Subjects Stream", item.value)}
                            disable={!isEditMode}
                        />
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                            <DatePickerField label="Date Completed" value={String(highschool["Year Completed"] || '')} disabled={!isEditMode} onChange={(val) => updateHighSchool("Year Completed", val)} />
                            <Text style={{ color: theme.textSecondary, fontSize: 12, marginBottom: 8 }}>Exam month is November. The date is the last day of November.</Text>

                            <TextInput
                                label="Highest Grade Passed"
                                value={String(highschool["Highest Grade Passed"] || '')}
                                onChangeText={(text) => updateHighSchool("Highest Grade Passed", text)}
                                style={[styles.input, { flex: 1, marginLeft: 5 }]}
                                editable={isEditMode}
                            />
                        </View>
                    </Card.Content>
                )}
            </Card>

            {/* Category 2: Tertiary Education */}
            <Card style={[styles.card, { backgroundColor: theme.bgSurface, borderColor: theme.border, borderWidth: 1 }]}>
                <Card.Title
                    title={`🎓 ${educationSection('tertiary')?.title} (${tertiary.length})`}
                    subtitle={getCsvSummary(tertiary, 'Qualification Name')}
                    subtitleNumberOfLines={2}
                    titleStyle={[styles.catTitle, { color: theme.textPrimary }]}
                    subtitleStyle={[styles.catSubtitle, { color: theme.textSecondary }]}
                    left={(props) => <IconButton {...props} icon="file-certificate-outline" iconColor={theme.accent} />}
                    right={(props) => (
                        <IconButton
                            {...props}
                            iconColor={theme.textSecondary}
                            icon={expandedCategories.tertiary ? "chevron-up" : "chevron-down"}
                            onPress={() => toggleCategory('tertiary')}
                        />
                    )}
                />
                {expandedCategories.tertiary && (
                    <Card.Content>
                        <Divider style={{ marginBottom: 10, backgroundColor: theme.border }} />
                        {tertiary.length === 0 ? (
                            <View style={[styles.emptyCard, { backgroundColor: theme.bgDark, borderColor: theme.border, borderWidth: 1 }]}>
                                <Text style={[styles.emptyText, { color: theme.textSecondary }]}>ℹ️ No tertiary qualifications added yet.</Text>
                            </View>
                        ) : (
                            tertiary.map((qual, index) => {
                                const itemId = qual.id || `tert_${index}`;
                                const isItemExpanded = !!expandedItems[itemId];

                                return (
                                    <View key={`${itemId}-${index}`} style={[styles.subItemBox, { backgroundColor: theme.bgDark, borderColor: theme.border }]}>
                                        <View style={styles.subItemHeaderRow}>
                                            <Text style={[styles.subItemTitle, { color: theme.textPrimary }]}>
                                                {qual["Qualification Name"] ? `🎓 ${qual["Qualification Name"]}` : `Qualification #${index + 1}`}
                                                {qual.Institution ? ` (${qual.Institution})` : ''}
                                            </Text>
                                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                                <IconButton icon={isItemExpanded ? "chevron-up" : "chevron-down"} iconColor={theme.textSecondary} size={20} onPress={() => toggleItem(itemId)} />
                                                {isEditMode && <IconButton icon="delete" iconColor="#ef4444" size={20} onPress={() => removeTertiary(index)} />}
                                            </View>
                                        </View>
                                        {isItemExpanded && (
                                            <View style={{ marginTop: 8 }}>
                                                <Divider style={{ marginBottom: 8, backgroundColor: theme.border }} />
                                                <TextInput label="Qualification Name" value={qual["Qualification Name"] || ''} onChangeText={(text) => updateTertiary(index, 'Qualification Name', text)} style={styles.input} editable={isEditMode} />
                                                <TextInput label="Institution" value={qual["Institution"] || ''} onChangeText={(text) => updateTertiary(index, 'Institution', text)} style={styles.input} editable={isEditMode} />
                                                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                                                    <DatePickerField label="Date Completed" value={String(qual["Year"] || '')} disabled={!isEditMode} onChange={(val) => updateTertiary(index, 'Year', val)} />

                                                    <TextInput label="NQF Level (Optional)" value={String(qual["NQF Level"] || '')} onChangeText={(text) => updateTertiary(index, 'NQF Level', text)} style={[styles.input, { flex: 1, marginLeft: 5 }]} editable={isEditMode} />
                                                </View>
                                                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 6, paddingHorizontal: 4 }}>
                                                    <Text style={{ color: theme.textPrimary }}>Qualification Completed?</Text>
                                                    <Switch
                                                        value={qual.Completed !== false}
                                                        onValueChange={(val) => updateTertiary(index, 'Completed', val)}
                                                        disabled={!isEditMode}
                                                    />
                                                </View>
                                                {(() => {
                                                    const modules = getKeyModules(qual, index);
                                                    return (
                                                        <View>
                                                            <Text style={{ color: theme.textPrimary, fontWeight: 'bold', marginBottom: 6 }}>
                                                                Key Modules / Major Subjects ({modules.length})
                                                            </Text>
                                                            {modules.length === 0 ? (
                                                                <Text style={{ color: theme.textSecondary, fontSize: 12, fontStyle: 'italic', marginBottom: 8 }}>
                                                                    No key modules added yet.
                                                                </Text>
                                                            ) : modules.map((mod, modIdx) => (
                                                                <View key={mod.id || modIdx} style={{ flexDirection: 'row', alignItems: 'center' }}>
                                                                    <TextInput
                                                                        label={`Module #${modIdx + 1}`}
                                                                        value={mod.name || mod.text || ''}
                                                                        onChangeText={(text) => updateKeyModule(index, modIdx, text)}
                                                                        placeholder="e.g. Financial Accounting 3"
                                                                        style={[styles.input, { flex: 1 }]}
                                                                        editable={isEditMode}
                                                                    />
                                                                    {isEditMode && (
                                                                        <IconButton icon="delete" iconColor="#ef4444" size={20} onPress={() => removeKeyModule(index, modIdx)} />
                                                                    )}
                                                                </View>
                                                            ))}
                                                            {isEditMode && (
                                                                <Button
                                                                    mode="outlined"
                                                                    icon="plus"
                                                                    compact
                                                                    textColor={theme.accent}
                                                                    onPress={() => addKeyModule(index)}
                                                                    style={{ marginTop: 6, alignSelf: 'flex-start', borderColor: theme.accent }}
                                                                >
                                                                    Add Key Module
                                                                </Button>
                                                            )}
                                                        </View>
                                                    );
                                                })()}
                                            </View>
                                        )}
                                    </View>
                                );
                            })
                        )}
                        {isEditMode && <Button mode="contained" icon="plus" onPress={addTertiary} style={[styles.addBtn, { backgroundColor: theme.accent }]}>Add Tertiary Qualification</Button>}
                    </Card.Content>
                )}
            </Card>

            <Card style={[styles.card, { backgroundColor: theme.bgSurface, borderColor: theme.border, borderWidth: 1 }]}>
                <Card.Title
                    title={`📚 ${educationSection('shortCourses')?.title} (${shortCourses.length})`}
                    titleStyle={[styles.catTitle, { color: theme.textPrimary }]}
                    left={(props) => <IconButton {...props} icon="book-open-variant" iconColor={theme.accent} />}
                    right={(props) => (
                        <IconButton {...props} iconColor={theme.textSecondary} icon={expandedCategories.shortCourses ? "chevron-up" : "chevron-down"} onPress={() => toggleCategory('shortCourses')} />
                    )}
                />
                {expandedCategories.shortCourses && (
                    <Card.Content>
                        <Divider style={{ marginBottom: 10, backgroundColor: theme.border }} />
                        {shortCourses.map((course, index) => (
                            <View key={course.id || index} style={[styles.subItemBox, { backgroundColor: theme.bgDark, borderColor: theme.border }]}>
                                <View style={styles.subItemHeaderRow}>
                                    <Text style={[styles.subItemTitle, { color: theme.textPrimary }]}>{course.name || `Short Course #${index + 1}`}</Text>
                                    {isEditMode && <IconButton icon="delete" iconColor="#ef4444" size={20} onPress={() => removeShortCourse(index)} />}
                                </View>
                                <TextInput label="Course Title" value={course.name || ''} onChangeText={(text) => updateShortCourse(index, 'name', text)} style={styles.input} editable={isEditMode} />
                                <TextInput label="Training Provider" value={course.provider || ''} onChangeText={(text) => updateShortCourse(index, 'provider', text)} style={styles.input} editable={isEditMode} />
                                <TextInput label="Duration / Hours" value={course.duration || ''} onChangeText={(text) => updateShortCourse(index, 'duration', text)} style={styles.input} editable={isEditMode} />
                                <DatePickerField label="Date Completed" value={String(course.dateCompleted || '')} disabled={!isEditMode} onChange={(val) => updateShortCourse(index, 'dateCompleted', val)} />
                            </View>
                        ))}
                        {isEditMode && <Button mode="contained" icon="plus" onPress={addShortCourse} style={[styles.addBtn, { backgroundColor: theme.accent }]}>Add Short Course</Button>}
                    </Card.Content>
                )}
            </Card>

            <Card style={[styles.card, { backgroundColor: theme.bgSurface, borderColor: theme.border, borderWidth: 1 }]}>
                <Card.Title
                    title={`📜 ${educationSection('certifications')?.title} (${artisanalCerts.length + itCerts.length + profCerts.length + regCerts.length + techCerts.length})`}
                    subtitle={CERTIFICATION_TYPES.map((item) => item.title).join(' · ')}
                    titleStyle={[styles.catTitle, { color: theme.textPrimary }]}
                    left={(props) => <IconButton {...props} icon="certificate" iconColor={theme.accent} />}
                    right={(props) => (
                        <IconButton {...props} iconColor={theme.textSecondary} icon={expandedCategories.certifications ? "chevron-up" : "chevron-down"} onPress={() => toggleCategory('certifications')} />
                    )}
                />
                {expandedCategories.certifications && (
                    <Card.Content>
                        {CERTIFICATION_TYPES.map((type) => type.storageKey === 'artisanalCertifications' ? (
                        <View key={type.storageKey}>
            {/* Category: Artisanal & Trade Test (Red Seal) */}
            <Card style={[styles.card, { backgroundColor: theme.bgSurface, borderColor: theme.border, borderWidth: 1 }]}>
                <Card.Title
                    title={`🔧 ${certificationType('artisanalCertifications')?.title} (${artisanalCerts.length})`}
                    subtitle={getCsvSummary(artisanalCerts, 'trade') || getCsvSummary(artisanalCerts, 'name')}
                    subtitleNumberOfLines={2}
                    titleStyle={[styles.catTitle, { color: theme.textPrimary }]}
                    subtitleStyle={[styles.catSubtitle, { color: theme.textSecondary }]}
                    left={(props) => <IconButton {...props} icon="wrench-outline" iconColor={theme.accent} />}
                    right={(props) => (
                        <IconButton
                            {...props}
                            iconColor={theme.textSecondary}
                            icon={expandedCategories.artisanal ? "chevron-up" : "chevron-down"}
                            onPress={() => toggleCategory('artisanal')}
                        />
                    )}
                />
                {expandedCategories.artisanal && (
                    <Card.Content>
                        <Divider style={{ marginBottom: 10, backgroundColor: theme.border }} />
                        {artisanalCerts.length === 0 ? (
                            <View style={[styles.emptyCard, { backgroundColor: theme.bgDark, borderColor: theme.border, borderWidth: 1 }]}>
                                <Text style={[styles.emptyText, { color: theme.textSecondary }]}>ℹ️ No artisanal/trade test qualifications added yet (e.g. Red Seal Electrician, Boilermaker, Welder, Fitter & Turner).</Text>
                            </View>
                        ) : (
                            artisanalCerts.map((cert, index) => {
                                const itemId = cert.id || `art_${index}`;
                                const isItemExpanded = !!expandedItems[itemId];

                                return (
                                    <View key={`${itemId}-${index}`} style={[styles.subItemBox, { backgroundColor: theme.bgDark, borderColor: theme.border }]}>
                                        <View style={styles.subItemHeaderRow}>
                                            <Text style={[styles.subItemTitle, { color: theme.textPrimary }]}>
                                                {cert.trade ? `🔧 ${cert.trade}` : (cert.name ? `🔧 ${cert.name}` : `Trade Qualification #${index + 1}`)}
                                                {cert.issuingBodyOrSeta ? ` (${cert.issuingBodyOrSeta})` : ''}
                                            </Text>
                                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                                <IconButton icon={isItemExpanded ? "chevron-up" : "chevron-down"} iconColor={theme.textSecondary} size={20} onPress={() => toggleItem(itemId)} />
                                                {isEditMode && <IconButton icon="delete" iconColor="#ef4444" size={20} onPress={() => removeArtisanalCert(index)} />}
                                            </View>
                                        </View>
                                        {isItemExpanded && (
                                            <View style={{ marginTop: 8 }}>
                                                <Divider style={{ marginBottom: 8, backgroundColor: theme.border }} />
                                                <Text style={[styles.label, { color: theme.textSecondary }]}>Designated Trade / Occupation</Text>
                                                <Dropdown
                                                    style={styles.dropdown}
                                                    dropdownPosition="auto"
                                                    data={SA_TRADES}
                                                    labelField="label"
                                                    valueField="value"
                                                    placeholder="Select Designated Trade"
                                                    value={cert.trade || ''}
                                                    onChange={item => updateArtisanalCert(index, 'trade', item.value)}
                                                    disable={!isEditMode}
                                                />
                                                <TextInput
                                                    label="Trade Title / Specialisation (if other)"
                                                    value={cert.name || ''}
                                                    onChangeText={(text) => updateArtisanalCert(index, 'name', text)}
                                                    style={styles.input}
                                                    placeholder="e.g. Red Seal Section 28 Welder"
                                                    editable={isEditMode}
                                                />
                                                <Text style={[styles.label, { color: theme.textSecondary }]}>Accredited Trade Test Centre / SETA</Text>
                                                <Dropdown
                                                    style={styles.dropdown}
                                                    dropdownPosition="auto"
                                                    data={SA_TRADE_CENTRES}
                                                    labelField="label"
                                                    valueField="value"
                                                    placeholder="Select Issuing Body / SETA"
                                                    value={cert.issuingBodyOrSeta || ''}
                                                    onChange={item => updateArtisanalCert(index, 'issuingBodyOrSeta', item.value)}
                                                    disable={!isEditMode}
                                                />
                                                <TextInput
                                                    label="Contract / Serial / Certificate No."
                                                    value={cert.contractOrCertificateNumber || ''}
                                                    onChangeText={(text) => updateArtisanalCert(index, 'contractOrCertificateNumber', text)}
                                                    style={styles.input}
                                                    editable={isEditMode}
                                                />
                                                <DatePickerField label="Date Trade Test Passed" value={String(cert.yearObtained || '')} disabled={!isEditMode} onChange={(val) => updateArtisanalCert(index, 'yearObtained', val)} />
                                            </View>
                                        )}
                                    </View>
                                );
                            })
                        )}
                        {isEditMode && <Button mode="contained" icon="plus" onPress={addArtisanalCert} style={[styles.addBtn, { backgroundColor: theme.accent }]}>Add Trade / Artisanal Qualification</Button>}
                    </Card.Content>
                )}
            </Card>
                        </View>
                        ) : type.storageKey === 'itCertifications' ? (
                        <View key={type.storageKey}>
            <Card style={[styles.card, { backgroundColor: theme.bgDark, borderColor: theme.border, borderWidth: 1 }]}>
                <Card.Title
                    title={`🖥️ ${certificationType('itCertifications')?.title} (${itCerts.length})`}
                    titleStyle={[styles.catTitle, { color: theme.textPrimary }]}
                    left={(props) => <IconButton {...props} icon="monitor" iconColor={theme.accent} />}
                    right={(props) => (
                        <IconButton {...props} iconColor={theme.textSecondary} icon={expandedCategories.it ? "chevron-up" : "chevron-down"} onPress={() => toggleCategory('it')} />
                    )}
                />
                {expandedCategories.it && (
                    <Card.Content>
                        {itCerts.map((cert, index) => (
                            <View key={cert.id || index} style={[styles.subItemBox, { backgroundColor: theme.bgDark, borderColor: theme.border }]}>
                                <View style={styles.subItemHeaderRow}>
                                    <Text style={[styles.subItemTitle, { color: theme.textPrimary }]}>{cert.name || `IT Certification #${index + 1}`}</Text>
                                    {isEditMode && <IconButton icon="delete" iconColor="#ef4444" size={20} onPress={() => removeItCert(index)} />}
                                </View>
                                <TextInput label="IT Certification Name" value={cert.name || ''} onChangeText={(text) => updateItCert(index, 'name', text)} style={styles.input} editable={isEditMode} />
                                <TextInput label="Issuing Body / Provider" value={cert.provider || ''} onChangeText={(text) => updateItCert(index, 'provider', text)} style={styles.input} editable={isEditMode} />
                                <TextInput label="Certificate / License ID" value={cert.certNumber || ''} onChangeText={(text) => updateItCert(index, 'certNumber', text)} style={styles.input} editable={isEditMode} />
                                <DatePickerField label="Date Obtained" value={String(cert.yearObtained || '')} disabled={!isEditMode} onChange={(val) => updateItCert(index, 'yearObtained', val)} />
                            </View>
                        ))}
                        {isEditMode && <Button mode="contained" icon="plus" onPress={addItCert} style={[styles.addBtn, { backgroundColor: theme.accent }]}>Add IT Certification</Button>}
                    </Card.Content>
                )}
            </Card>
                        </View>
                        ) : type.storageKey === 'professionalCertifications' ? (
                        <View key={type.storageKey}>
            {/* Category 4: Professional Certifications */}
            <Card style={[styles.card, { backgroundColor: theme.bgSurface, borderColor: theme.border, borderWidth: 1 }]}>
                <Card.Title
                    title={`📜 ${certificationType('professionalCertifications')?.title} (${profCerts.length})`}
                    subtitle={getCsvSummary(profCerts, 'name')}
                    subtitleNumberOfLines={2}
                    titleStyle={[styles.catTitle, { color: theme.textPrimary }]}
                    subtitleStyle={[styles.catSubtitle, { color: theme.textSecondary }]}
                    left={(props) => <IconButton {...props} icon="badge-account-horizontal-outline" iconColor={theme.accent} />}
                    right={(props) => (
                        <IconButton
                            {...props}
                            iconColor={theme.textSecondary}
                            icon={expandedCategories.professional ? "chevron-up" : "chevron-down"}
                            onPress={() => toggleCategory('professional')}
                        />
                    )}
                />
                {expandedCategories.professional && (
                    <Card.Content>
                        <Divider style={{ marginBottom: 10, backgroundColor: theme.border }} />
                        {profCerts.length === 0 ? (
                            <View style={[styles.emptyCard, { backgroundColor: theme.bgDark, borderColor: theme.border, borderWidth: 1 }]}>
                                <Text style={[styles.emptyText, { color: theme.textSecondary }]}>ℹ️ No professional certifications added yet.</Text>
                            </View>
                        ) : (
                            profCerts.map((cert, index) => {
                                const itemId = cert.id || `prof_${index}`;
                                const isItemExpanded = !!expandedItems[itemId];

                                return (
                                    <View key={`${itemId}-${index}`} style={[styles.subItemBox, { backgroundColor: theme.bgDark, borderColor: theme.border }]}>
                                        <View style={styles.subItemHeaderRow}>
                                            <Text style={[styles.subItemTitle, { color: theme.textPrimary }]}>
                                                {cert.name ? `📜 ${cert.name}` : `Certification #${index + 1}`}
                                                {cert.institution ? ` (${cert.institution})` : ''}
                                            </Text>
                                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                                <IconButton icon={isItemExpanded ? "chevron-up" : "chevron-down"} iconColor={theme.textSecondary} size={20} onPress={() => toggleItem(itemId)} />
                                                {isEditMode && <IconButton icon="delete" iconColor="#ef4444" size={20} onPress={() => removeProfCert(index)} />}
                                            </View>
                                        </View>
                                        {isItemExpanded && (
                                            <View style={{ marginTop: 8 }}>
                                                <Divider style={{ marginBottom: 8, backgroundColor: theme.border }} />
                                                <TextInput label="Certification Name" value={cert.name || ''} onChangeText={(text) => updateProfCert(index, 'name', text)} style={styles.input} editable={isEditMode} />
                                                <TextInput label="Issuing Body / Institution" value={cert.institution || ''} onChangeText={(text) => updateProfCert(index, 'institution', text)} style={styles.input} editable={isEditMode} />
                                                
                                                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                                                    <DatePickerField label="Date Obtained" value={String(cert.yearObtained || '')} disabled={!isEditMode} onChange={(val) => updateProfCert(index, 'yearObtained', val)} />

                                                    <DatePickerField label="Expiry Date" value={String(cert.expiryYear || '')} disabled={!isEditMode} onChange={(val) => updateProfCert(index, 'expiryYear', val)} />
                                                </View>
                                                <TextInput label="Registration No." value={cert.certNumber || ''} onChangeText={(text) => updateProfCert(index, 'certNumber', text)} style={styles.input} editable={isEditMode} />
                                            </View>
                                        )}
                                    </View>
                                );
                            })
                        )}
                        {isEditMode && <Button mode="contained" icon="plus" onPress={addProfCert} style={[styles.addBtn, { backgroundColor: theme.accent }]}>Add Professional Certification</Button>}
                    </Card.Content>
                )}
            </Card>
                        </View>
                        ) : type.storageKey === 'regulatoryCertifications' ? (
                        <View key={type.storageKey}>
            {/* Category 5: Regulatory & Statutory Certifications */}
            <Card style={[styles.card, { backgroundColor: theme.bgSurface, borderColor: theme.border, borderWidth: 1 }]}>
                <Card.Title
                    title={`⚖️ ${certificationType('regulatoryCertifications')?.title} (${regCerts.length})`}
                    subtitle={getCsvSummary(regCerts, 'name')}
                    subtitleNumberOfLines={2}
                    titleStyle={[styles.catTitle, { color: theme.textPrimary }]}
                    subtitleStyle={[styles.catSubtitle, { color: theme.textSecondary }]}
                    left={(props) => <IconButton {...props} icon="scale-balance" iconColor={theme.accent} />}
                    right={(props) => (
                        <IconButton
                            {...props}
                            iconColor={theme.textSecondary}
                            icon={expandedCategories.regulatory ? "chevron-up" : "chevron-down"}
                            onPress={() => toggleCategory('regulatory')}
                        />
                    )}
                />
                {expandedCategories.regulatory && (
                    <Card.Content>
                        <Divider style={{ marginBottom: 10, backgroundColor: theme.border }} />
                        {regCerts.length === 0 ? (
                            <View style={[styles.emptyCard, { backgroundColor: theme.bgDark, borderColor: theme.border, borderWidth: 1 }]}>
                                <Text style={[styles.emptyText, { color: theme.textSecondary }]}>ℹ️ No regulatory/statutory certs added yet (e.g. FSCA RE5, OHS Safety Officer, PSIRA).</Text>
                            </View>
                        ) : (
                            regCerts.map((cert, index) => {
                                const itemId = cert.id || `reg_${index}`;
                                const isItemExpanded = !!expandedItems[itemId];

                                return (
                                    <View key={`${itemId}-${index}`} style={[styles.subItemBox, { backgroundColor: theme.bgDark, borderColor: theme.border }]}>
                                        <View style={styles.subItemHeaderRow}>
                                            <Text style={[styles.subItemTitle, { color: theme.textPrimary }]}>
                                                {cert.name ? `⚖️ ${cert.name}` : `Regulatory Cert #${index + 1}`}
                                                {cert.issuingBody ? ` (${cert.issuingBody})` : ''}
                                            </Text>
                                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                                <IconButton icon={isItemExpanded ? "chevron-up" : "chevron-down"} iconColor={theme.textSecondary} size={20} onPress={() => toggleItem(itemId)} />
                                                {isEditMode && <IconButton icon="delete" iconColor="#ef4444" size={20} onPress={() => removeRegCert(index)} />}
                                            </View>
                                        </View>
                                        {isItemExpanded && (
                                            <View style={{ marginTop: 8 }}>
                                                <Divider style={{ marginBottom: 8, backgroundColor: theme.border }} />
                                                <TextInput label="Regulatory Cert / License Name" value={cert.name || ''} onChangeText={(text) => updateRegCert(index, 'name', text)} style={styles.input} editable={isEditMode} />
                                                <TextInput label="Issuing Authority / Statutory Body" value={cert.issuingBody || ''} onChangeText={(text) => updateRegCert(index, 'issuingBody', text)} style={styles.input} editable={isEditMode} />
                                                <TextInput label="License / Practice Number" value={cert.licenseNumber || ''} onChangeText={(text) => updateRegCert(index, 'licenseNumber', text)} style={styles.input} editable={isEditMode} />
                                                
                                                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                                                    <DatePickerField label="Date Issued" value={String(cert.yearObtained || '')} disabled={!isEditMode} onChange={(val) => updateRegCert(index, 'yearObtained', val)} />

                                                    <DatePickerField label="Expiry Date" value={String(cert.expiryYear || '')} disabled={!isEditMode} onChange={(val) => updateRegCert(index, 'expiryYear', val)} />
                                                </View>
                                            </View>
                                        )}
                                    </View>
                                );
                            })
                        )}
                        {isEditMode && <Button mode="contained" icon="plus" onPress={addRegCert} style={[styles.addBtn, { backgroundColor: theme.accent }]}>Add Regulatory Certification</Button>}
                    </Card.Content>
                )}
            </Card>
                        </View>
                        ) : type.storageKey === 'technicalCertifications' ? (
                        <View key={type.storageKey}>
            {/* Category 4: Technical Certifications */}
            <Card style={[styles.card, { backgroundColor: theme.bgSurface, borderColor: theme.border, borderWidth: 1 }]}>
                <Card.Title
                    title={`💻 ${certificationType('technicalCertifications')?.title} (${techCerts.length})`}
                    subtitle={getCsvSummary(techCerts, 'name')}
                    subtitleNumberOfLines={2}
                    titleStyle={[styles.catTitle, { color: theme.textPrimary }]}
                    subtitleStyle={[styles.catSubtitle, { color: theme.textSecondary }]}
                    left={(props) => <IconButton {...props} icon="laptop-account" iconColor={theme.accent} />}
                    right={(props) => (
                        <IconButton
                            {...props}
                            iconColor={theme.textSecondary}
                            icon={expandedCategories.technical ? "chevron-up" : "chevron-down"}
                            onPress={() => toggleCategory('technical')}
                        />
                    )}
                />
                {expandedCategories.technical && (
                    <Card.Content>
                        <Divider style={{ marginBottom: 10, backgroundColor: theme.border }} />
                        {techCerts.length === 0 ? (
                            <View style={[styles.emptyCard, { backgroundColor: theme.bgDark, borderColor: theme.border, borderWidth: 1 }]}>
                                <Text style={[styles.emptyText, { color: theme.textSecondary }]}>ℹ️ No technical certifications added yet (e.g. AWS, Cisco CCNA, CompTIA).</Text>
                            </View>
                        ) : (
                            techCerts.map((cert, index) => {
                                const itemId = cert.id || `tech_cert_${index}`;
                                const isItemExpanded = !!expandedItems[itemId];

                                return (
                                    <View key={`${itemId}-${index}`} style={[styles.subItemBox, { backgroundColor: theme.bgDark, borderColor: theme.border }]}>
                                        <View style={styles.subItemHeaderRow}>
                                            <Text style={[styles.subItemTitle, { color: theme.textPrimary }]}>
                                                {cert.name ? `💻 ${cert.name}` : `Technical Cert #${index + 1}`}
                                                {cert.provider ? ` (${cert.provider})` : ''}
                                            </Text>
                                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                                <IconButton icon={isItemExpanded ? "chevron-up" : "chevron-down"} iconColor={theme.textSecondary} size={20} onPress={() => toggleItem(itemId)} />
                                                {isEditMode && <IconButton icon="delete" iconColor="#ef4444" size={20} onPress={() => removeTechCert(index)} />}
                                            </View>
                                        </View>
                                        {isItemExpanded && (
                                            <View style={{ marginTop: 8 }}>
                                                <Divider style={{ marginBottom: 8, backgroundColor: theme.border }} />
                                                <TextInput label="Technical Cert Name (e.g. AWS Architect, CCNA)" value={cert.name || ''} onChangeText={(text) => updateTechCert(index, 'name', text)} style={styles.input} editable={isEditMode} />
                                                <TextInput label="Provider / Platform (e.g. AWS, Cisco, Microsoft)" value={cert.provider || ''} onChangeText={(text) => updateTechCert(index, 'provider', text)} style={styles.input} editable={isEditMode} />
                                                
                                                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                                                    <DatePickerField label="Date Obtained" value={String(cert.yearObtained || '')} disabled={!isEditMode} onChange={(val) => updateTechCert(index, 'yearObtained', val)} />

                                                    <TextInput label="Cert ID / License No." value={cert.certNumber || ''} onChangeText={(text) => updateTechCert(index, 'certNumber', text)} style={[styles.input, { flex: 1, marginLeft: 5 }]} editable={isEditMode} />
                                                </View>
                                            </View>
                                        )}
                                    </View>
                                );
                            })
                        )}
                        {isEditMode && <Button mode="contained" icon="plus" onPress={addTechCert} style={[styles.addBtn, { backgroundColor: theme.accent }]}>Add Technical Certification</Button>}
                    </Card.Content>
                )}
            </Card>
                        </View>
                        ) : null)}
                    </Card.Content>
                )}
            </Card>


        </KeyboardAwareScrollView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1 },
    card: { marginBottom: 14, borderRadius: 8 },
    catTitle: { fontSize: 14, fontWeight: 'bold' },
    catSubtitle: { fontSize: 11 },
    subItemBox: { borderWidth: 1, borderRadius: 8, padding: 10, marginBottom: 10 },
    subItemHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    subItemTitle: { fontWeight: 'bold', fontSize: 13, flex: 1 },
    input: { marginBottom: 8 },
    addBtn: { marginTop: 8, alignSelf: 'flex-start' },
    emptyCard: { padding: 12, borderRadius: 8, marginBottom: 10 },
    emptyText: { fontSize: 13 },
    yearSelectorRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
    yearText: { fontSize: 17, fontWeight: 'bold', marginHorizontal: 10 },
    monthGridTitle: { fontSize: 12, fontWeight: 'bold', marginBottom: 8, textAlign: 'center' },
    dayGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start' },
    dayItem: { width: '13%', margin: '0.6%', paddingVertical: 8, borderRadius: 6, borderWidth: 1, alignItems: 'center' },
    dayText: { fontSize: 12, fontWeight: 'bold' },
    selectedDayText: { color: '#ffffff' },
    dropdown: { height: 50, marginBottom: 8 },
    label: { fontSize: 12, marginBottom: 4, marginTop: 4, fontWeight: '500' }
});

export default Education;
