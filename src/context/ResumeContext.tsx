// @ts-nocheck
import React, { createContext, useState, useEffect, useContext, useRef } from 'react';
import { ResumeContextType } from '../types/context';
export const ResumeContext = createContext<ResumeContextType | null>(null);
import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import NetInfo from '@react-native-community/netinfo';
import { Storage } from '../utils/storage';
import { AuthContext, identityMigrationLocked } from './AuthContext';
import { coreStore, createExpoCoordinator } from '../store/coreClient';
import {
    configurationsFromDocument,
    inMemoryPrintDefaults,
    profileMaySync,
    sessionFromProfile,
    stripEphemeralPrintOptions,
} from '@jobready/core';

// Dynamic backend URL is resolved from AuthContext

const fetchWithTimeout = async (url, options = {}, timeout = 5000) => {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeout);
    try {
        const response = await fetch(url, {
            ...options,
            signal: controller.signal
        });
        clearTimeout(id);
        return response;
    } catch (err) {
        clearTimeout(id);
        throw err;
    }
};

export const buildEmptyResumeTemplate = (resumeId, userEmail = "") => {
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    return {
        id: resumeId,
        "personal details": {
            names: { firstName: "", MiddleName: "", MaidenName: "", Surname: "", Prefix: "" },
            identity: { idNumber: "", idMask: true },
            contact: { Email: userEmail || "", Phone: "", "Phone-alt": "", LinkedIn: "", Website: "" },
            address: { "Home Address": "", "AddressType": "Home / Physical" },
            addresses: [
                {
                    id: `addr_${nowMs}_0`,
                    addressType: "Home / Physical",
                    unitOrHouseNo: "",
                    streetAddress: "",
                    suburbOrVillage: "",
                    cityOrTown: "",
                    province: "",
                    postalCode: "",
                    visible: true
                }
            ],
            licensing: { Drivers: "None", Motorcycle: "None" },
            demographics: { Gender: "None", Nationality: "", Race: "", Disability: "None", MaritalStatus: "Single" },
            legal: { "Criminal Record": false, Details: "" },
            languages: [{ Language: "English", proficiency: "Fluent", visible: true }]
        },
        "professional summary": "",
        experience: [
            {
                id: `exp_${nowMs}_0`,
                Organization: "",
                Role: "",
                Department: "",
                "Start Date": "",
                "End Date": "",
                "Key Responsibilities": [],
                "Responsibility Format": "list",
                "Reason for Leaving": "",
                "Systems Used": [],
                "Achievements": [],
                visible: true,
                updatedAt: nowIso,
                updatedAtMs: nowMs
            }
        ],
        education: { 
            highschool: { 
                "Province Department": "", 
                "Year Completed": "", 
                "Highest Grade Passed": "",
                "Subjects Stream": "",
                visible: true 
            }, 
            tertiary: [
                { 
                    id: `tert_${nowMs}_0`, 
                    Institution: "", 
                    "Qualification Name": "", 
                    "NQF Level": "", 
                    Year: "", 
                    Completed: false, 
                    "Key Modules": [], 
                    visible: true,
                    updatedAt: nowIso,
                    updatedAtMs: nowMs
                }
            ],
            professionalCertifications: [],
            itCertifications: [],
            artisanalCertifications: [],
            shortCourses: [],
            technicalCertifications: [],
            regulatoryCertifications: []
        },
        Skills: {
            Tech: [{ id: `tech_${nowMs}_0`, name: "", howObtained: "Self-Taught", yearsInUse: "", visible: true }],
            Soft: [{ id: `soft_${nowMs}_0`, name: "", visible: true }],
            NonAcadCerts: [],
            SystemsUsed: []
        },
        skills: {
            Tech: [{ id: `tech_${nowMs}_0`, name: "", howObtained: "Self-Taught", yearsInUse: "", visible: true }],
            Soft: [{ id: `soft_${nowMs}_0`, name: "", visible: true }],
            NonAcadCerts: [],
            SystemsUsed: []
        },
        References: [
            { 
                id: `ref_${nowMs}_0`, 
                name: "", 
                org: "", 
                relation: "", 
                phone: "", 
                email: "", 
                visible: true,
                updatedAt: nowIso,
                updatedAtMs: nowMs
            }
        ],
        updatedAt: nowIso,
        updatedAtMs: nowMs
    };
};

export const ResumeProvider = ({ children }) => {
    const { user, backendUrl } = useContext(AuthContext);
    const [meta, setMeta] = useState([]);
    const [activeResumeId, setActiveResumeId] = useState(null);
    const [resumeData, setResumeData] = useState(null);
    const resumeDataRef = useRef(null);
    const [loading, setLoading] = useState(true);
    const [saveStatus, setSaveStatus] = useState('saved');
    const markSaveStatus = (next) => {
        setSaveStatus((prev) => (prev === next ? prev : next));
    };

    const DEFAULT_UI_SETTINGS = {
        TechFormat: 'bullet',
        SoftFormat: 'bullet',
        ProfCertsFormat: 'bullet',
        NonAcadCertsFormat: 'bullet',
        SystemsUsedFormat: 'bullet',
        AddressFormat: 'list',
        Layout: 'professional',
        layoutManifestId: 'professional',
        previewThemeToken: 'professional',
        previewExportFormat: 'pdf',
        previewMatchExport: true,
        layoutStripIds: ['professional', 'sidebar_25_75_v1', 'modern', 'minimalist', 'chronological', 'functional'],
        placeholders: {
            Tech: "- Skill {Details}\n- e.g. React {Advanced}\n- e.g. JavaScript {Intermediate}",
            Soft: "- Skill {Details}\n- e.g. Leadership {Team Management}\n- e.g. Communication {Presentation}",
            ProfCerts: "- Certification/Designation {Issuer}\n- e.g. PMP {PMI}\n- e.g. AWS Solutions Architect {Amazon}",
            NonAcadCerts: "- Certification/Designation {Issuer}\n- e.g. First Aid Level 1 {Red Cross}\n- e.g. Fire Fighting {Safety First}",
            SystemsUsed: "- SystemName {List of functionalities used}\n- e.g. MS Word {Document formatting, Mail merge}",
            Address: "- Street Address\n- Suburb/Town\n- City\n- Postal Code"
        }
    };
    const [uiSettings, setUiSettings] = useState(DEFAULT_UI_SETTINGS);

    // Two-Way Sync Engine Implementation
    const syncResumes = async (profileId, token) => {
        if (!profileId || !token) return;
        
        try {
            const net = await NetInfo.fetch();
            if (!net.isConnected) return;
            // 1. Fetch Server Manifest
            const manifestResponse = await fetchWithTimeout(`${backendUrl}/sync/manifest`, {
                headers: { 'Authorization': `Bearer ${token}` }
            }, 5000);
            
            if (!manifestResponse.ok) {
                console.warn(`[Sync] Failed to fetch manifest: ${manifestResponse.status}`);
                return;
            }
            
            const serverManifest = await manifestResponse.json();
            const serverManifestMap = new Map(serverManifest.map(item => [item.id, item.last_modified]));
            
            // 2. Load Local Metadata
            const localMeta = await Storage.loadMeta(profileId);
            const localMetaMap = new Map(localMeta.map(item => [item.id, item.lastModified]));
            
            const toUpload = [];
            const toDownloadIds = [];
            
            // Compare Local against Server
            for (const item of localMeta) {
                const serverTime = serverManifestMap.get(item.id);
                if (serverTime === undefined) {
                    toUpload.push(item.id);
                } else if (item.lastModified > serverTime) {
                    toUpload.push(item.id);
                }
            }
            
            // Compare Server against Local
            for (const item of serverManifest) {
                const localTime = localMetaMap.get(item.id);
                if (localTime === undefined) {
                    toDownloadIds.push(item.id);
                } else if (item.last_modified > localTime) {
                    toDownloadIds.push(item.id);
                }
            }
            
            // 3. Process Downloads
            if (toDownloadIds.length > 0) {
                console.log(`[Sync] Downloading ${toDownloadIds.length} updated resumes from server...`);
                const downloadResponse = await fetchWithTimeout(`${backendUrl}/sync/resumes`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                }, 5000);
                
                if (downloadResponse.ok) {
                    const serverResumes = await downloadResponse.json();
                    const updatedMeta = [...localMeta];
                    
                    for (const serverRes of serverResumes) {
                        if (toDownloadIds.includes(serverRes.id)) {
                            await Storage.saveResumeData(profileId, serverRes.id, serverRes.data_json);
                            
                            const metaIndex = updatedMeta.findIndex(m => m.id === serverRes.id);
                            const lastModMs = serverRes.last_modified;
                            
                            if (metaIndex >= 0) {
                                updatedMeta[metaIndex] = {
                                    ...updatedMeta[metaIndex],
                                    name: serverRes.name,
                                    lastModified: lastModMs
                                };
                            } else {
                                updatedMeta.push({
                                    id: serverRes.id,
                                    name: serverRes.name,
                                    lastModified: lastModMs
                                });
                            }
                        }
                    }
                    
                    await Storage.saveMeta(profileId, updatedMeta);
                    setMeta(updatedMeta);
                    
                    if (activeResumeId && toDownloadIds.includes(activeResumeId)) {
                        await switchResume(activeResumeId);
                    }
                }
            }
            
            // 4. Process Uploads
            if (toUpload.length > 0) {
                console.log(`[Sync] Uploading ${toUpload.length} local resume modifications to server...`);
                const itemsToPush = [];
                for (const resId of toUpload) {
                    const data = await Storage.loadResumeData(profileId, resId);
                    const metaItem = localMeta.find(m => m.id === resId);
                    if (data && metaItem) {
                        itemsToPush.push({
                            id: resId,
                            profile_id: profileId,
                            name: metaItem.name,
                            data_json: data,
                            last_modified: metaItem.lastModified
                        });
                    }
                }
                
                if (itemsToPush.length > 0) {
                    const pushResponse = await fetchWithTimeout(`${backendUrl}/sync/push`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${token}`
                        },
                        body: JSON.stringify({ items: itemsToPush })
                    }, 5000);
                    
                    if (pushResponse.ok) {
                        const pushResult = await pushResponse.json();
                        
                        // Handle Conflicts (Server version is newer)
                        if (pushResult.status === 'conflict' && pushResult.conflicts.length > 0) {
                            const updatedMeta = [...localMeta];
                            for (const conflict of pushResult.conflicts) {
                                console.warn(`[Sync] Conflict on ${conflict.id}: Server version is newer. Overwriting local.`);
                                await Storage.saveResumeData(profileId, conflict.id, conflict.data_json);
                                
                                const metaIndex = updatedMeta.findIndex(m => m.id === conflict.id);
                                if (metaIndex >= 0) {
                                    updatedMeta[metaIndex] = {
                                        ...updatedMeta[metaIndex],
                                        name: conflict.name,
                                        lastModified: conflict.last_modified
                                    };
                                }
                            }
                            await Storage.saveMeta(profileId, updatedMeta);
                            setMeta(updatedMeta);
                            
                            if (activeResumeId && pushResult.conflicts.some(c => c.id === activeResumeId)) {
                                await switchResume(activeResumeId);
                            }
                        }
                    }
                }
            }
        } catch (error) {
            console.warn('[Sync] Server synchronization skipped:', error.message);
        }
    };

    // Synchronize UI Settings Manifest and Push/Pull
    const syncUiSettings = async (profileId, token) => {
        if (!profileId || !token) return;
        try {
            const net = await NetInfo.fetch();
            if (!net.isConnected) return;

            const manifestResponse = await fetchWithTimeout(`${backendUrl}/sync/ui_settings/manifest`, {
                headers: { 'Authorization': `Bearer ${token}` }
            }, 5000);
            if (!manifestResponse.ok) return;
            const serverManifest = await manifestResponse.json();
            const serverManifestMap = new Map(
                serverManifest.map(item => [item.config_id || item.resume_id, item.last_modified])
            );

            const localMeta = await Storage.loadMeta(profileId);
            const toUpload = [];
            const toDownloadIds = [];

            for (const item of localMeta) {
                const localSettings = await Storage.loadUiSettings(profileId, item.id);
                const serverTime = serverManifestMap.get(item.id);
                if (localSettings) {
                    const localTime = localSettings.lastModified || 0;
                    if (serverTime === undefined || localTime > serverTime) {
                        toUpload.push(item.id);
                    }
                }
            }

            for (const item of serverManifest) {
                const configKey = item.config_id || item.resume_id;
                const localSettings = await Storage.loadUiSettings(profileId, configKey);
                const localTime = localSettings ? (localSettings.lastModified || 0) : 0;
                if (item.last_modified > localTime) {
                    toDownloadIds.push(item.config_id || item.resume_id);
                }
            }

            if (toDownloadIds.length > 0) {
                const downloadResponse = await fetchWithTimeout(`${backendUrl}/sync/ui_settings`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                }, 5000);
                if (downloadResponse.ok) {
                    const serverSettings = await downloadResponse.json();
                    for (const serverSet of serverSettings) {
                        const configKey = serverSet.config_id || serverSet.resume_id;
                        if (toDownloadIds.includes(configKey)) {
                            await Storage.saveUiSettings(profileId, configKey, {
                                layout: serverSet.layout || 'professional',
                                personal_details_settings: serverSet.personal_details_settings || {},
                                skills_settings: serverSet.skills_settings || {},
                                experience_settings: serverSet.experience_settings || {},
                                education_settings: serverSet.education_settings || {},
                                tertiary_education_settings: serverSet.tertiary_education_settings || {},
                                references_settings: serverSet.references_settings || {},
                                languages_settings: serverSet.languages_settings || {},
                                placeholders: serverSet.placeholders || {},
                                lastModified: serverSet.last_modified
                            });
                        }
                    }
                    if (activeResumeId && toDownloadIds.includes(activeResumeId)) {
                        const activeSettings = await Storage.loadUiSettings(profileId, activeResumeId);
                        if (activeSettings) setUiSettings(activeSettings);
                    }
                }
            }

            if (toUpload.length > 0) {
                const itemsToPush = [];
                for (const resId of toUpload) {
                    const settings = await Storage.loadUiSettings(profileId, resId);
                    if (settings) {
                        itemsToPush.push({
                            config_id: resId,
                            resume_id: resId,
                            profile_id: profileId,
                            format_switches: {
                                Layout: settings.layout,
                                ...(settings.personal_details_settings || {}),
                                TechFormat: settings.skills_settings?.tech_format,
                                SoftFormat: settings.skills_settings?.soft_format,
                            },
                            layout: settings.layout || 'professional',
                            personal_details_settings: settings.personal_details_settings || {},
                            skills_settings: settings.skills_settings || {},
                            experience_settings: settings.experience_settings || {},
                            education_settings: settings.education_settings || {},
                            tertiary_education_settings: settings.tertiary_education_settings || {},
                            references_settings: settings.references_settings || {},
                            languages_settings: settings.languages_settings || {},
                            placeholders: settings.placeholders || {},
                            last_modified: settings.lastModified || Date.now()
                        });
                    }
                }
                if (itemsToPush.length > 0) {
                    await fetchWithTimeout(`${backendUrl}/sync/ui_settings/push`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${token}`
                        },
                        body: JSON.stringify({ items: itemsToPush })
                    }, 5000);
                }
            }
        } catch (error) {
            console.warn('[Sync] UI settings synchronization skipped:', error.message);
        }
    };

    // Synchronize Field & Item Level Timestamps with Database (public.resume_timestamps)
    const syncTimestamps = async (profileId, token, resumeId, timestampItems = []) => {
        if (!profileId || !token || !resumeId) return;
        try {
            const net = await NetInfo.fetch();
            if (!net.isConnected) return;

            if (timestampItems.length > 0) {
                await fetchWithTimeout(`${backendUrl}/sync/timestamps/push`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        items: timestampItems.map(item => ({
                            id: item.id || `ts_${Date.now()}`,
                            resume_id: resumeId,
                            profile_id: profileId,
                            field_name: item.fieldName || item.field_name || 'root',
                            last_modified: item.updatedAt || new Date().toISOString(),
                            updated_at_ms: item.updatedAtMs || Date.now()
                        }))
                    })
                }, 5000);
            }

            const pullRes = await fetchWithTimeout(`${backendUrl}/sync/timestamps/pull/${resumeId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            }, 5000);

            if (pullRes.ok) {
                const serverTimestamps = await pullRes.json();
                await Storage.saveData(`ts_${profileId}_${resumeId}`, serverTimestamps);
            }
        } catch (err) {
            console.warn('[Sync] Timestamp synchronization skipped:', err.message);
        }
    };

    // Load data when user changes
    useEffect(() => {
        const loadInitialData = async () => {
            if (!user) {
                setMeta([]);
                resumeDataRef.current = null;
                setResumeData(null);
                setActiveResumeId(null);
                setLoading(false);
                return;
            }

            setLoading(true);
            await coreStore.whenReady();
            await coreStore.setActiveProfile(user.id);
            let doc = await coreStore.loadProfileDocument(user.id);
            const pd = doc.career_data['personal details'] || {};
            if (user.email && !pd.contact?.Email) {
                doc.career_data = {
                    ...doc.career_data,
                    'personal details': {
                        ...pd,
                        contact: { ...(pd.contact || {}), Email: user.email }
                    }
                };
                doc = await coreStore.saveProfileDocument(user.id, doc);
            }
            const configs = configurationsFromDocument(doc);
            setMeta(configs.map((c) => ({ id: c.id, name: c.name, lastModified: doc.updatedAtMs })));
            setActiveResumeId(configs[0]?.id || 'main_config');
            const career = ensureItemTimestamps(doc.career_data);
            resumeDataRef.current = career;
            setResumeData(career);
            const fmt = doc.resumes.resume_main.resume_PrintFormatting || {};
            const vis = doc.resumes.resume_main.resume_PrintVisibility || {};
            setUiSettings({
                ...DEFAULT_UI_SETTINGS,
                ...inMemoryPrintDefaults(),
                ...fmt,
                visibility_flags: vis,
                visibility: vis,
                isMain: true,
                lastModified: doc.updatedAtMs
            });
            setLoading(false);
            if (profileMaySync(sessionFromProfile(user))) {
                void createExpoCoordinator(() => user).flushProfile(user.id);
            }
        };
        loadInitialData();
    }, [user]);

    // Create New Resume
    const createResume = async (name = "New Resume") => {
        if (!user) return null;
        const id = `res_tag_${Date.now()}`;
        const doc = await coreStore.loadProfileDocument(user.id);
        doc.resumes.resume_targets.push({
            resume_id: id,
            resume_data: {
                resume_Name: name,
                resume_PopiaFieldMasks: { identity_Number: true, street_Number: true, street_Name: true },
                resume_PrintVisibility: {},
                resume_PrintFormatting: {}
            }
        });
        const saved = await coreStore.saveProfileDocument(user.id, doc);
        setMeta(configurationsFromDocument(saved).map((c) => ({ id: c.id, name: c.name, lastModified: saved.updatedAtMs })));
        await switchResume(id);
        if (profileMaySync(sessionFromProfile(user))) {
            void createExpoCoordinator(() => user).flushProfile(user.id);
        }
        return id;
    };

    // Switch Active Resume
    const switchResume = async (id) => {
        if (!user) return;
        setActiveResumeId(id);
        const doc = await coreStore.loadProfileDocument(user.id);
        const switchedCareer = ensureItemTimestamps(doc.career_data);
        resumeDataRef.current = switchedCareer;
        setResumeData(switchedCareer);
        const target = doc.resumes.resume_targets.find((t) => t.resume_id === id);
        const isMain = id === 'main_config' || !target;
        const overlay = isMain ? doc.resumes.resume_main : target.resume_data;
        const fmt = overlay.resume_PrintFormatting || {};
        const vis = overlay.resume_PrintVisibility || {};
        setUiSettings({
            ...DEFAULT_UI_SETTINGS,
            ...inMemoryPrintDefaults(),
            ...(fmt || {}),
            visibility_flags: vis,
            visibility: vis,
            isMain,
            lastModified: doc.updatedAtMs
        });
    };

    /** Layout / export / layout strip — session only, not written to local JSON or server. */
    const patchSessionUiSettings = (patch) => {
        setUiSettings((prev) => ({ ...prev, ...patch, lastModified: Date.now() }));
    };

    // Update UI Settings (Auto-Save) — persists section formatting + visibility, not layout/export.
    const updateUiSettings = async (newSettings) => {
        if (!user || !activeResumeId) return;
        const timestamp = Date.now();
        const settingsToSave = { ...newSettings, lastModified: timestamp };
        setUiSettings(settingsToSave);
        const doc = await coreStore.loadProfileDocument(user.id);
        const visFlags = settingsToSave.visibility_flags || settingsToSave.visibility;
        const { visibility_flags: _vf, visibility: _v, isMain: _im, lastModified: _lm, ...formatOnly } = settingsToSave;
        const persistedFormat = stripEphemeralPrintOptions(formatOnly);
        if (activeResumeId === 'main_config') {
            doc.resumes.resume_main.resume_PrintFormatting = {
                ...doc.resumes.resume_main.resume_PrintFormatting,
                ...persistedFormat,
            };
            if (visFlags && typeof visFlags === 'object') {
                doc.resumes.resume_main.resume_PrintVisibility = { ...(doc.resumes.resume_main.resume_PrintVisibility || {}), ...visFlags };
            }
        } else {
            const target = doc.resumes.resume_targets.find((t) => t.resume_id === activeResumeId);
            if (target) {
                target.resume_data.resume_PrintFormatting = {
                    ...target.resume_data.resume_PrintFormatting,
                    ...persistedFormat,
                };
                if (visFlags && typeof visFlags === 'object') {
                    target.resume_data.resume_PrintVisibility = { ...(target.resume_data.resume_PrintVisibility || {}), ...visFlags };
                }
            }
        }
        await coreStore.saveProfileDocument(user.id, doc);
        if (profileMaySync(sessionFromProfile(user))) {
            void createExpoCoordinator(() => user).flushProfile(user.id);
        }
    };

    // Ensure array items carry unique IDs and ISO + Epoch timestamps for DB parity
    const ensureItemTimestamps = (data) => {
        if (!data) return data;
        const nowIso = new Date().toISOString();
        const nowMs = Date.now();

        const stampArray = (arr) => {
            if (!Array.isArray(arr)) return arr;
            return arr.map((item, idx) => {
                if (typeof item !== 'object' || item === null) return item;
                return {
                    ...item,
                    id: item.id || `item_${nowMs}_${idx}_${Math.random().toString(36).substr(2, 5)}`,
                    updatedAt: item.updatedAt || nowIso,
                    updatedAtMs: item.updatedAtMs || nowMs
                };
            });
        };

        const hydrated = data;
        const personal = hydrated["personal details"] || hydrated.personal || {};
        const skills = hydrated.skills || hydrated.Skills || {};
        const education = hydrated.education || {};
        const stampedSkills = {
            ...skills,
            Tech: stampArray(skills.Tech),
            Soft: stampArray(skills.Soft),
            NonAcadCerts: stampArray(skills.NonAcadCerts),
            SystemsUsed: stampArray(skills.SystemsUsed)
        };
        const stampedRefs = stampArray(hydrated.References || hydrated.references);

        const summaryFrom = (value) => {
            if (value == null || value === false) return '';
            if (typeof value === 'string') return value.trim();
            if (Array.isArray(value)) return value.map((item) => summaryFrom(item)).filter(Boolean).join(' ').trim();
            if (typeof value === 'object') return summaryFrom(value.text || value.summary || value.content || value.value || '');
            return '';
        };
        const personalSummary = hydrated["personal details"] || hydrated.personal || {};
        const professionalSummary = summaryFrom(hydrated["professional summary"])
            || summaryFrom(hydrated.professional_summary)
            || summaryFrom(hydrated.professionalSummary)
            || summaryFrom(hydrated.summary)
            || summaryFrom(personalSummary["professional summary"])
            || summaryFrom(personalSummary.summary);

        const stampedJobs = stampArray(hydrated.experience);

        const next = {
            ...hydrated,
            "professional summary": professionalSummary,
            "personal details": {
                ...personal,
                addresses: stampArray(personal.addresses),
                languages: stampArray(personal.languages)
            },
            experience: stampedJobs,
            education: {
                ...education,
                tertiary: stampArray(education.tertiary),
                professionalCertifications: stampArray(education.professionalCertifications),
                technicalCertifications: stampArray(education.technicalCertifications),
                regulatoryCertifications: stampArray(education.regulatoryCertifications)
            },
            Skills: stampedSkills,
            skills: stampedSkills,
            References: stampedRefs,
            references: stampedRefs
        };
        delete next.summary;
        delete next.professional_summary;
        delete next.professionalSummary;
        if (next["personal details"]) {
            delete next["personal details"].summary;
            delete next["personal details"]["professional summary"];
        }
        return next;
    };

    const IDLE_SAVE_MS = 40_000;
    const persistTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pendingPersist = useRef<any>(null);
    const lastEditAt = useRef(0);
    const lastWrittenFingerprint = useRef<string | null>(null);
    const userRef = useRef(user);
    userRef.current = user;

    const careerFingerprint = (data) => {
        if (!data || typeof data !== 'object') return '';
        const { updatedAt, updatedAtMs, ...rest } = data;
        return JSON.stringify(rest);
    };

    const writeCareer = async (stampedData) => {
        const currentUser = userRef.current;
        if (!currentUser) return;
        try {
            const doc = await coreStore.saveMasterCareerData(stampedData, currentUser.id);
            lastWrittenFingerprint.current = careerFingerprint(stampedData);
            setMeta(configurationsFromDocument(doc).map((c) => ({ id: c.id, name: c.name, lastModified: stampedData.updatedAtMs })));
            if (profileMaySync(sessionFromProfile(currentUser))) {
                void createExpoCoordinator(() => currentUser).flushProfile(currentUser.id);
            }
            markSaveStatus(pendingPersist.current ? 'unsaved' : 'saved');
        } catch (err) {
            if (!pendingPersist.current) pendingPersist.current = stampedData;
            markSaveStatus('error');
        }
    };

    const flushResumeData = () => {
        if (persistTimer.current) {
            clearTimeout(persistTimer.current);
            persistTimer.current = null;
        }
        const data = pendingPersist.current;
        if (!data) return;
        pendingPersist.current = null;
        markSaveStatus('saving');
        void writeCareer(data);
    };

    useEffect(() => {
        const sub = AppState.addEventListener('change', (next) => {
            if (next !== 'active') {
                flushResumeData();
                return;
            }
            if (pendingPersist.current && Date.now() - lastEditAt.current >= IDLE_SAVE_MS) {
                flushResumeData();
            }
        });
        return () => {
            sub.remove();
            flushResumeData();
        };
    }, []);

    // Letters update the screen immediately. The record is written when typing stops, or when flushResumeData runs (field blur, leaving the app).
    const updateResumeData = async (newDataOrUpdater) => {
        if (identityMigrationLocked) return;
        if (!user || !activeResumeId) return;
        const timestamp = Date.now();
        const base = resumeDataRef.current;
        const raw =
            typeof newDataOrUpdater === 'function'
                ? newDataOrUpdater(base)
                : newDataOrUpdater;
        if (!raw) return;

        const stampedData = ensureItemTimestamps({
            ...raw,
            updatedAt: new Date(timestamp).toISOString(),
            updatedAtMs: timestamp
        });

        const fingerprint = careerFingerprint(stampedData);
        const unchanged = fingerprint === careerFingerprint(resumeDataRef.current);
        if (fingerprint === lastWrittenFingerprint.current) {
            if (persistTimer.current) {
                clearTimeout(persistTimer.current);
                persistTimer.current = null;
            }
            pendingPersist.current = null;
            markSaveStatus('saved');
            if (!unchanged) {
                resumeDataRef.current = stampedData;
                setResumeData(stampedData);
            }
            return;
        }
        if (unchanged && pendingPersist.current) return;

        resumeDataRef.current = stampedData;
        setResumeData(stampedData);
        pendingPersist.current = stampedData;
        markSaveStatus('unsaved');
        lastEditAt.current = Date.now();
        if (persistTimer.current) clearTimeout(persistTimer.current);
        persistTimer.current = setTimeout(() => {
            persistTimer.current = null;
            flushResumeData();
        }, IDLE_SAVE_MS);
    };

    // Toggle Item Selection for Targeted CV Views
    const toggleTargetedItemSelection = async (sectionName, itemId, isSelected) => {
        if (!user || !activeResumeId || !resumeData) return;
        const currentSelections = resumeData.selections || { experience: {}, tertiary: {}, skills: {}, references: {} };
        const sectionSelections = { ...(currentSelections[sectionName] || {}) };
        sectionSelections[itemId] = isSelected;

        const updatedData = {
            ...resumeData,
            selections: {
                ...currentSelections,
                [sectionName]: sectionSelections
            }
        };

        await updateResumeData(updatedData);
    };

    // Rename Resume
    const renameResume = async (id, newName) => {
        if (!user) return;
        const doc = await coreStore.loadProfileDocument(user.id);
        if (id === 'main_config') doc.resumes.resume_main.resume_Name = newName;
        else {
            const target = doc.resumes.resume_targets.find((t) => t.resume_id === id);
            if (target) target.resume_data.resume_Name = newName;
        }
        const saved = await coreStore.saveProfileDocument(user.id, doc);
        setMeta(configurationsFromDocument(saved).map((c) => ({ id: c.id, name: c.name, lastModified: saved.updatedAtMs })));
        if (profileMaySync(sessionFromProfile(user))) {
            void createExpoCoordinator(() => user).flushProfile(user.id);
        }
    };

    // Duplicate Resume
    const duplicateResume = async (id) => {
        if (!user) return null;
        
        const doc = await coreStore.loadProfileDocument(user.id);
        const source = id === 'main_config'
            ? doc.resumes.resume_main
            : doc.resumes.resume_targets.find((t) => t.resume_id === id)?.resume_data;
        if (!source) return null;
        const newId = `res_tag_${Date.now()}`;
        doc.resumes.resume_targets.push({
            resume_id: newId,
            resume_data: { ...JSON.parse(JSON.stringify(source)), resume_Name: `${source.resume_Name} - Copy` }
        });
        const saved = await coreStore.saveProfileDocument(user.id, doc);
        setMeta(configurationsFromDocument(saved).map((c) => ({ id: c.id, name: c.name, lastModified: saved.updatedAtMs })));
        await switchResume(newId);
        if (profileMaySync(sessionFromProfile(user))) {
            void createExpoCoordinator(() => user).flushProfile(user.id);
        }
        return newId;
    };

    // Delete Resume
    const deleteResume = async (id) => {
        if (!user) return;
        if (id === 'main_config') return;
        const doc = await coreStore.loadProfileDocument(user.id);
        doc.resumes.resume_targets = doc.resumes.resume_targets.filter((t) => t.resume_id !== id);
        const saved = await coreStore.saveProfileDocument(user.id, doc);
        const nextMeta = configurationsFromDocument(saved).map((c) => ({ id: c.id, name: c.name, lastModified: saved.updatedAtMs }));
        setMeta(nextMeta);
        if (activeResumeId === id) {
            await switchResume('main_config');
        }

        // Delete is handled locally; in a full sync it would flag delete. 
        // For simple sync, manifest comparison handles it (server removes items that are no longer present).
    };

    return (
        <ResumeContext.Provider value={{
            meta,
            activeResumeId,
            resumeData,
            loading,
            uiSettings,
            updateUiSettings,
            patchSessionUiSettings,
            createResume,
            switchResume,
            updateResumeData,
            flushResumeData,
            saveStatus,
            toggleTargetedItemSelection,
            renameResume,
            deleteResume,
            duplicateResume,
            syncResumes
        }}>
            {children}
        </ResumeContext.Provider>
    );
};
