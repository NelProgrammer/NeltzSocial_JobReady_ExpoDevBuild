// @ts-nocheck
import React, { createContext, useState, useEffect } from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Storage } from '../utils/storage';
import { getBackendUrl } from '../utils/backendUrl';
import { AuthContextType } from '../types/context';
import {
  deriveDisplayNameFromEmail,
  generateAbbreviationProfileId,
  createGuestPlaceholder,
  existingGuestProfile,
  keepSingleGuestProfile,
  createLocalProfileRecord,
  createServerProfileRecord,
  commitActiveProfile,
  ensureOfflineSessionState,
  replaceSessionWithGuest,
  deleteProfileState,
  rewriteStorageKey,
  upgradedGuestProfile,
  dobPasswordYyyymmdd,
  careerIdentity,
  loginNameFromTyped,
  uniqueLoginName,
  autoUpgradeLoginName,
  profileDocumentKey,
  hashIdentityFields,
  identityValuesFromCareer,
  retainDobPasswordFlag,
  applyStageProfileName,
  profileLoginName,
  listedRecentProfiles,
  shouldCopyLocalDocumentToServer,
  upsertPendingLocalDeletion,
  clearPendingLocalDeletion,
  PENDING_LOCAL_DELETION_KEY,
  QUICK_START_NAME,
  EXPO_IDENTITY_KEYS,
} from '@jobready/core';
import { resetResumeWorkbenchSession } from '../hooks/resumeWorkbenchSession';
import { bootstrapResumeFixturesIfNeeded } from '../qa/bootstrapResumeFixtures';
import { coreStore } from '../store/coreClient';

export { deriveDisplayNameFromEmail, generateAbbreviationProfileId };
export let identityMigrationLocked = false;

export const AuthContext = createContext<AuthContextType>({
  user: null,
  profiles: [],
  loading: true,
  login: async () => {},
  logout: async () => {},
  createProfile: async () => {},
  deleteProfile: async () => {},
  quickStart: async () => {},
  createGuestProfile: async () => {},
  autoUpgradeGuestToLocal: async () => {},
  changeProfilePassword: async () => {},
  backendUrl: '',
});

// Simple fetch wrapper; AbortController may be undefined in Jest
const fetchWithTimeout = async (url, options = {}, timeout = 5000) => {
  if (typeof AbortController === 'undefined') {
    return fetch(url, options);
  }
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(id);
    return response;
  } catch (err) {
    clearTimeout(id);
    throw err;
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [pendingDeletions, setPendingDeletions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [backendUrl, setBackendUrl] = useState(() => getBackendUrl());

  // Load custom backend URL override from Storage on startup if present
  useEffect(() => {
    const loadCustomUrl = async () => {
      try {
        const savedCustomUrl = await Storage.get(Storage.KEYS.CUSTOM_BACKEND_URL);
        if (savedCustomUrl && typeof savedCustomUrl === 'string' && savedCustomUrl.trim()) {
          setBackendUrl(savedCustomUrl.trim());
        }
      } catch (e) {
        console.error('[Auth] Failed to load custom backend URL', e);
      }
    };
    loadCustomUrl();
  }, []);

  const setCustomBackendUrl = async (url: string) => {
    try {
      const cleanUrl = (url || '').trim().replace(/\/+$/, '');
      if (!cleanUrl) {
        await Storage.remove(Storage.KEYS.CUSTOM_BACKEND_URL);
        setBackendUrl(getBackendUrl());
      } else {
        await Storage.set(Storage.KEYS.CUSTOM_BACKEND_URL, cleanUrl);
        setBackendUrl(cleanUrl);
      }
    } catch (e) {
      console.error('[Auth] Failed to set custom backend URL', e);
    }
  };

  // Background profile synchronization with server (Non-blocking)
  const syncRemoteProfilesBackground = async (localProfiles) => {
    try {
      const lastActiveId = await Storage.get(Storage.KEYS.LAST_ACTIVE_ID);
      const tokenBearer =
        (localProfiles || []).find((p) => p.id === lastActiveId)?.accessToken ||
        (localProfiles || []).find((p) => p.accessToken)?.accessToken;
      if (!tokenBearer) {
        return;
      }
      const response = await fetchWithTimeout(
        `${backendUrl}/auth/profiles`,
        { headers: { Authorization: `Bearer ${tokenBearer}` } },
        3000
      );
      if (response && response.ok) {
        const serverProfiles = await response.json();
        const currentLocal = (await Storage.get(Storage.KEYS.PROFILES)) || localProfiles || [];
        const serverMap = new Map(serverProfiles.map((p: any) => [p.profile_id, p]));
        const localMap = new Map(currentLocal.map((p: any) => [p.id, p]));
        const mergedProfiles = [];

        for (const s of serverProfiles) {
          const local = localMap.get(s.profile_id);
          if (local) {
            mergedProfiles.push({
              ...local,
              email: s.email || local.email,
              name: s.name || local.name,
              accessToken: s.access_token || local.accessToken || null,
            });
          } else {
            mergedProfiles.push({
              id: s.profile_id,
              name: s.name || deriveDisplayNameFromEmail(s.email) || 'Cloud User',
              email: s.email || '',
              accessToken: s.access_token || null,
              created: new Date().toISOString(),
              lastLogin: Date.now(),
            });
          }
        }

        for (const l of currentLocal) {
          if (!serverMap.has(l.id)) {
            mergedProfiles.push(l);
          }
        }

        await Storage.set(Storage.KEYS.PROFILES, mergedProfiles);
        setProfiles(mergedProfiles);

        const currentActiveId = await Storage.get(Storage.KEYS.LAST_ACTIVE_ID);
        if (currentActiveId) {
          const updatedActive = mergedProfiles.find((p: any) => p.id === currentActiveId);
          if (updatedActive) {
            setUser(updatedActive);
          }
        }
      }
    } catch (apiErr: any) {
      // Gracefully suppress network/offline errors during background sync
      // App continues seamlessly in local/offline mode
    }
  };

  useEffect(() => {
    const initAuth = async () => {
      let profilesArray = [];
      try {
        // 1. Load Local Profiles from AsyncStorage immediately
        const storedProfiles = await Storage.get(Storage.KEYS.PROFILES) || [];
        const lastActiveId = await Storage.get(Storage.KEYS.LAST_ACTIVE_ID);
        const bootstrapped = ensureOfflineSessionState(storedProfiles, lastActiveId, {
          bootstrapGuest: process.env.NODE_ENV !== 'test',
        });
        profilesArray = bootstrapped.profiles;
        let activeId = bootstrapped.activeId;
        await coreStore.whenReady();
        const rewritten = await coreStore.rewriteLocalProfileIds(profilesArray, activeId);
        profilesArray = rewritten.profiles.map((profile) => applyStageProfileName({
          ...profile,
          passwordIsDob: retainDobPasswordFlag(profile),
        }));
        activeId = rewritten.activeId;
        profilesArray = keepSingleGuestProfile(profilesArray, activeId);
        if (activeId && !profilesArray.some((profile) => profile.id === activeId)) {
          activeId = existingGuestProfile(profilesArray)?.id || profilesArray[0]?.id;
        }
        const qaProfiles = await bootstrapResumeFixturesIfNeeded(profilesArray);
        if (qaProfiles) {
          profilesArray = qaProfiles;
          activeId = profilesArray[0]?.id;
          await Storage.set(Storage.KEYS.LAST_ACTIVE_ID, activeId);
        }
        await Storage.set(Storage.KEYS.PROFILES, profilesArray);
        if (activeId) await Storage.set(Storage.KEYS.LAST_ACTIVE_ID, activeId);
        setProfiles(profilesArray);
        setPendingDeletions(await readPendingLocalDeletions());

        for (const p of profilesArray) {
          await coreStore.ensureCanonicalProfileStorage(p.id);
        }

        let activeProfile = profilesArray.find((p) => p.id === activeId);

        if (activeProfile) {
          if (activeProfile.passwordChangeCountdown !== undefined && activeProfile.passwordChangeCountdown > 0) {
            activeProfile.passwordChangeCountdown -= 1;
            const updated = profilesArray.map(p => p.id === activeProfile.id ? activeProfile : p);
            await Storage.set(Storage.KEYS.PROFILES, updated);
            setProfiles(updated);
          }
          setUser(activeProfile);
          await Storage.set(Storage.KEYS.LAST_ACTIVE_ID, activeProfile.id);
          if (activeProfile.accessToken) {
            const appToken = await AsyncStorage.getItem('jr_app_install_token');
            if (!appToken) {
              activeProfile.accessToken = undefined;
              await Storage.remove(Storage.KEYS.LAST_ACTIVE_ID);
              setUser(null);
            } else {
              try {
                const reply = await fetch(`${backendUrl}/auth/session-trust`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${activeProfile.accessToken}` },
                  body: JSON.stringify({ app_install_token: appToken }),
                });
                const body = reply.ok ? await reply.json() : {};
                if (body.full_login_required) {
                  activeProfile.accessToken = undefined;
                  await Storage.remove(Storage.KEYS.LAST_ACTIVE_ID);
                  setUser(null);
                }
              } catch {
                /* offline session stays local */
              }
            }
          }
        } else {
          if (process.env.NODE_ENV !== 'test') {
            const guest = createGuestPlaceholder();
            setUser(guest);
            setProfiles([guest]);
            await Storage.set(Storage.KEYS.PROFILES, [guest]);
            await Storage.set(Storage.KEYS.LAST_ACTIVE_ID, guest.id);
          } else {
            setUser(null);
          }
        }
      } catch (e) {
        console.error('[Auth] Initialization failed', e);
      } finally {
        // Unlock UI immediately for 0ms blocking offline startup
        setLoading(false);
      }

      // 3. Initiate Non-blocking Background Profile Sync with server (if not in test mode)
      if (process.env.NODE_ENV !== 'test') {
        syncRemoteProfilesBackground(profilesArray);
        void retryPendingLocalDeletions();
      }
    };
    initAuth();
  }, [backendUrl]);

  const login = async (profileId, password) => {
    try {
      const profile = (profiles || []).find(p => p.id === profileId);
      if (!profile) return;
      if (profile.password && String(password || '') !== String(profile.password)) {
        throw new Error('Password does not match.');
      }

      if ((profile.accessToken || profile.isOnline) && !profile.accessToken) {
        const pass = password || profile.password;
        if (!profile.email || !pass) {
          throw new Error('Sign in to reactivate this Online or Social profile.');
        }
        await signupOrLogin(profile.email, pass, profile.name || deriveDisplayNameFromEmail(profile.email), profile.socialLinks || {});
        return;
      }

      let updatedProfile = { ...profile, lastLogin: Date.now() };
      if (updatedProfile.passwordChangeCountdown !== undefined && updatedProfile.passwordChangeCountdown > 0) {
        updatedProfile.passwordChangeCountdown -= 1;
      }

      const updatedProfiles = profiles.map(p =>
        p.id === profileId ? updatedProfile : p
      );

      await Storage.set(Storage.KEYS.PROFILES, updatedProfiles);
      await Storage.set(Storage.KEYS.LAST_ACTIVE_ID, profileId);

      setProfiles(updatedProfiles);
      setUser(updatedProfile);
      resetResumeWorkbenchSession(profileId);
    } catch (e) {
      console.error('[Auth] Login failed', e);
      throw e;
    }
  };

  const endSessionForLogin = async () => {
    await Storage.remove(Storage.KEYS.LAST_ACTIVE_ID);
    setUser(null);
  };

  const logout = async () => {
    try {
      await Storage.remove(Storage.KEYS.LAST_ACTIVE_ID);
      if (process.env.NODE_ENV === 'test') {
        setUser(null);
        return;
      }
      const next = replaceSessionWithGuest(profiles || []);
      await Storage.set(Storage.KEYS.PROFILES, next.profiles);
      await Storage.set(Storage.KEYS.LAST_ACTIVE_ID, next.guest.id);

      setProfiles(next.profiles);
      setUser(next.guest);
    } catch (e) {
      console.error('[Auth] Logout failed', e);
    }
  };

  const deleteProfile = async (targetId: string) => {
    try {
      const next = deleteProfileState(profiles || [], targetId, user?.id);
      let updatedList = next.profiles;
      let nextActiveUser = user;

      if (next.guest) {
        nextActiveUser = next.guest;
        await Storage.set(Storage.KEYS.LAST_ACTIVE_ID, next.guest.id);
      }

      await Storage.set(Storage.KEYS.PROFILES, updatedList);
      setProfiles(updatedList);
      setUser(nextActiveUser);
    } catch (e) {
      console.error('[Auth] Delete profile failed', e);
    }
  };

  const autoUpgradeGuestToLocal = async ({ firstName, middleName, surname, idNumber, dob }: any) => {
    try {
      if (!user || !user.isGuest) return user;

      const taken = (profiles || []).filter(p => p.id !== user.id).map(p => profileLoginName(p));
      const upgradedProfile = {
        ...user,
        ...upgradedGuestProfile({ firstName, middleName, surname, idNumber, dob }),
        id: user.id,
        name: uniqueLoginName(autoUpgradeLoginName(firstName, middleName, surname), taken),
        passwordIsDob: true,
        passwordChangeCountdown: 5,
        created: user.created || new Date().toISOString(),
      };

      const updatedProfiles = commitActiveProfile(profiles || [], upgradedProfile);
      await Storage.set(Storage.KEYS.PROFILES, updatedProfiles);
      await Storage.set(Storage.KEYS.LAST_ACTIVE_ID, user.id);
      const doc = await coreStore.loadProfileDocument(user.id);
      const career = doc?.career_data || {};
      const personal = career['personal details'] || {};
      personal.identity = { ...(personal.identity || {}), dateOfBirth: dob, idNumber };
      career['personal details'] = personal;
      await coreStore.saveProfileDocument(user.id, { ...doc, career_data: career });
      setProfiles(updatedProfiles);
      setUser(upgradedProfile);
      return upgradedProfile;
    } catch (e) {
      console.error('[Auth] Auto-upgrade failed:', e);
      return null;
    }
  };

  const changeProfilePassword = async (profileId, newPassword) => {
    try {
      const updatedProfiles = (profiles || []).map(p => {
        if (p.id === profileId) {
          const copy = { ...p, password: newPassword, passwordIsDob: false };
          delete copy.passwordChangeCountdown;
          return copy;
        }
        return p;
      });

      await Storage.set(Storage.KEYS.PROFILES, updatedProfiles);
      setProfiles(updatedProfiles);
      if (user?.id === profileId) {
        const active = updatedProfiles.find(p => p.id === profileId);
        setUser(active);
      }
    } catch (e) {
      console.error('[Auth] Change password failed:', e);
    }
  };

  const renameProfile = async (profileId, newName, dobOverride) => {
    const cleanName = loginNameFromTyped(String(newName || '').trim());
    if (!cleanName) return { error: 'Enter a login name.' };
    const profile = (profiles || []).find(p => p.id === profileId);
    if (!profile) return { error: 'Profile not found.' };
    let next = { ...profile };
    if (profile.accessToken || profile.isOnline) {
      next = { ...next, name: cleanName };
    } else {
      const taken = (profiles || []).filter(p => p.id !== profileId).map(p => profileLoginName(p));
      next = { ...next, name: uniqueLoginName(cleanName, taken) };
      if (!profile.password) {
        const doc = await coreStore.loadProfileDocument(profileId);
        const dob = dobOverride || dobPasswordYyyymmdd(careerIdentity(doc?.career_data));
        if (!dob) return { error: 'Enter Date of Birth (YYYYMMDD, e.g. 19940101).' };
        next = { ...next, isGuest: false, isLocal: true, password: dob, passwordIsDob: true, passwordChangeCountdown: 5 };
        const career = doc?.career_data || {};
        const personal = career['personal details'] || {};
        personal.identity = { ...(personal.identity || {}), dateOfBirth: dob };
        career['personal details'] = personal;
        if (doc) await coreStore.saveProfileDocument(profileId, { ...doc, career_data: career });
      }
      next = applyStageProfileName(next);
    }
    const updatedProfiles = (profiles || []).map(p => (p.id === profileId ? next : p));
    await Storage.set(Storage.KEYS.PROFILES, updatedProfiles);
    setProfiles(updatedProfiles);
    setUser(next);
    return { password: next.password };
  };

  const saveActiveProfile = async (newProfile, baseProfiles?) => {
    const updatedProfiles = commitActiveProfile(baseProfiles || profiles || [], newProfile);
    await Storage.set(Storage.KEYS.PROFILES, updatedProfiles);
    await Storage.set(Storage.KEYS.LAST_ACTIVE_ID, newProfile.id);
    setProfiles(updatedProfiles);
    setUser(newProfile);
    return newProfile;
  };

  const readPendingLocalDeletions = async () => {
    try {
      return JSON.parse((await AsyncStorage.getItem(PENDING_LOCAL_DELETION_KEY)) || '[]');
    } catch {
      return [];
    }
  };

  const writePendingLocalDeletions = async (markers) => {
    await AsyncStorage.setItem(PENDING_LOCAL_DELETION_KEY, JSON.stringify(markers || []));
    setPendingDeletions(markers || []);
  };

  const syncLocalDeletionMarkers = async (record) => {
    if (!record?.accessToken) return;
    const identity = await identityAuthFields();
    const markers = await readPendingLocalDeletions();
    for (const marker of markers) {
      try {
        await fetch(`${backendUrl}/auth/local-deletion`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${record.accessToken}` },
          body: JSON.stringify({
            local_profile_id: marker.localProfileId,
            device_token: marker.deviceToken || identity.device_token,
            app_install_token: marker.appInstallToken || identity.app_install_token,
          }),
        });
      } catch {
        /* retry on the next connected opportunity */
      }
    }
    try {
      const reply = await fetch(`${backendUrl}/auth/local-deletion?app_install_token=${encodeURIComponent(identity.app_install_token)}`, {
        headers: { Authorization: `Bearer ${record.accessToken}` },
      });
      if (reply.ok) {
        const body = await reply.json();
        let next = await readPendingLocalDeletions();
        for (const remote of body?.markers || []) {
          next = upsertPendingLocalDeletion(next, {
            localProfileId: remote.local_profile_id,
            serverProfileId: remote.server_profile_id,
            deviceToken: remote.device_token,
            appInstallToken: remote.app_install_token,
          });
        }
        await writePendingLocalDeletions(next);
      }
    } catch {
      /* offline keeps the device marker */
    }
  };

  const retryPendingLocalDeletions = async () => {
    const markers = await readPendingLocalDeletions();
    let current = (await Storage.get(Storage.KEYS.PROFILES)) || profiles || [];
    for (const marker of markers) {
      const fromKey = profileDocumentKey(marker.localProfileId);
      const toKey = profileDocumentKey(marker.serverProfileId);
      const source = await AsyncStorage.getItem(fromKey);
      const dest = await AsyncStorage.getItem(toKey);
      if (shouldCopyLocalDocumentToServer(source, dest)) {
        await AsyncStorage.setItem(toKey, source);
        await AsyncStorage.removeItem(fromKey);
      }
      current = current.filter((p) => p.id !== marker.localProfileId);
      const leftover = await AsyncStorage.getItem(fromKey);
      if (!leftover) {
        await writePendingLocalDeletions(clearPendingLocalDeletion(await readPendingLocalDeletions(), marker.localProfileId));
        const server = current.find((p) => p.id === marker.serverProfileId);
        if (server?.accessToken) {
          try {
            await fetch(`${backendUrl}/auth/local-deletion/complete`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${server.accessToken}` },
              body: JSON.stringify({ local_profile_id: marker.localProfileId, app_install_token: marker.appInstallToken }),
            });
          } catch {
            /* server marker clears on the next connected retry */
          }
        }
      }
    }
    await Storage.set(Storage.KEYS.PROFILES, current);
    setProfiles(current);
    const active = current.find((p) => p.id === user?.id) || current.find((p) => p.accessToken);
    if (active?.accessToken) await syncLocalDeletionMarkers(active);
  };

  const createLocalProfile = async (name, socialLinks = {}, extras = {}) => {
    const taken = (profiles || []).map(p => profileLoginName(p));
    return saveActiveProfile({
      ...createLocalProfileRecord(name, socialLinks, extras),
      name: uniqueLoginName(loginNameFromTyped(name), taken),
      created: new Date().toISOString(),
    });
  };

  const careerText = (raw) => {
    if (!raw) return '';
    try { return JSON.stringify(JSON.parse(raw).career_data || {}); } catch { return raw; }
  };

  const applyServerAuth = async (result, socialLinks = {}, extras = {}) => {
    if (!result?.profile_id && !result?.user?.id && !result?.id) {
      throw new Error('Server did not return a profile id');
    }
    const record = {
      ...createServerProfileRecord(result, { ...extras, socialLinks }),
      created: new Date().toISOString(),
    };
    const fromId = user?.id;
    let baseProfiles = profiles || [];
    identityMigrationLocked = true;
    try {
      if (fromId && fromId !== record.id) {
        const fromKey = profileDocumentKey(fromId);
        const toKey = profileDocumentKey(record.id);
        const source = await AsyncStorage.getItem(fromKey);
        const dest = await AsyncStorage.getItem(toKey);
        if (shouldCopyLocalDocumentToServer(source, dest)) {
          await AsyncStorage.setItem(toKey, source);
          await AsyncStorage.removeItem(fromKey);
        }
        baseProfiles = baseProfiles.filter(p => p.id !== fromId);
        const leftoverKey = await AsyncStorage.getItem(fromKey);
        if (leftoverKey) {
          const identity = await identityAuthFields();
          await writePendingLocalDeletions(upsertPendingLocalDeletion(await readPendingLocalDeletions(), {
            localProfileId: fromId,
            serverProfileId: record.id,
            deviceToken: identity.device_token,
            appInstallToken: identity.app_install_token,
          }));
        } else {
          await writePendingLocalDeletions(clearPendingLocalDeletion(await readPendingLocalDeletions(), fromId));
        }
        setProfiles(baseProfiles);
      }
    } finally {
      identityMigrationLocked = false;
    }
    if (result.trusted === false && record.accessToken) {
      await new Promise((resolve) => {
        Alert.alert('Trust this device', 'This device is not trusted for this profile. Trust it after this login?', [
          { text: 'Not now', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Trust', onPress: () => resolve(true) },
        ]);
      }).then(async (trustIt) => {
        if (!trustIt) return;
        const identity = await identityAuthFields();
        await fetch(`${backendUrl}/auth/trust`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${record.accessToken}` },
          body: JSON.stringify(identity),
        });
      });
    }
    const saved = await saveActiveProfile(record, baseProfiles);
    void syncLocalDeletionMarkers(saved);
    return saved;
  };

  const identityAuthFields = async () => {
    let device = await AsyncStorage.getItem('jr_device_token');
    let app = await AsyncStorage.getItem('jr_app_install_token');
    if (!device) {
      device = `dev_${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
      await AsyncStorage.setItem('jr_device_token', device);
    }
    if (!app) {
      app = `app_${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
      await AsyncStorage.setItem('jr_app_install_token', app);
    }
    const doc = user?.id ? await coreStore.loadProfileDocument(user.id) : null;
    const hashes = await hashIdentityFields(identityValuesFromCareer(doc?.career_data));
    const addresses = doc?.career_data?.['personal details']?.addresses || [];
    const first = addresses[0] || {};
    const address_hint = [first.suburbOrTownship, first.cityOrTown, first.province, first.postalCode].filter(Boolean).join(', ');
    return { hashes, device_token: device, app_install_token: app, device_id: device, address_hint };
  };

  const postAuth = async (path, email, password, name, socialLinks = {}) => {
    const identity = await identityAuthFields();
    const body = path === '/auth/signup' ? { email, password, name, ...identity } : { email, password, ...identity };
    const once = () => fetchWithTimeout(
      `${backendUrl}${path}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      5000,
    );
    let res = await once();
    if (res.ok) {
      let payload = await res.json();
      if (!payload?.profile_id && !payload?.user?.id && !payload?.id) {
        res = await once();
        payload = res.ok ? await res.json() : payload;
      }
      if (res.ok) return applyServerAuth(payload, socialLinks, { email, password, name, linkedSocials: ['email'] });
    }
    throw new Error(`Online ${path === '/auth/signup' ? 'sign up' : 'login'} failed (${res.status})`);
  };

  const signupOrLogin = async (email, password, name, socialLinks = {}) => {
    try {
      return await postAuth('/auth/signup', email, password, name, socialLinks);
    } catch {
      return postAuth('/auth/login', email, password, name, socialLinks);
    }
  };

  const createProfile = async (name, socialLinks = {}, credentials = {}) => {
    const email = credentials.email || (name && name.includes('@') ? name : '');
    const password = credentials.password;
    const derivedName = email ? deriveDisplayNameFromEmail(email) : name;
    const forceLocal = Boolean(socialLinks.local);

    if (email && password && !forceLocal) {
      try {
        if (credentials.signup) return await postAuth('/auth/signup', email, password, derivedName, socialLinks);
        if (credentials.login) return await postAuth('/auth/login', email, password, derivedName, socialLinks);
        return await signupOrLogin(email, password, derivedName, socialLinks);
      } catch (e) {
        console.warn('[Auth] Job 2 signup/login unavailable, keeping a local profile:', e.message);
        return createLocalProfile(derivedName, socialLinks, { email, password });
      }
    }

    const socialProvider = credentials.provider || (!forceLocal && Object.keys(socialLinks).find((k) => k !== 'local'));
    const socialToken = credentials.token;
    if (socialProvider && socialToken && !forceLocal) {
      try {
        const response = await fetchWithTimeout(
          `${backendUrl}/auth/verify`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ provider: socialProvider, token: socialToken }),
          },
          5000,
        );
        if (response.ok) {
          return applyServerAuth(await response.json(), socialLinks, {
            linkedSocials: [socialProvider],
            name: derivedName,
          });
        }
      } catch (e) {
        console.warn('[Auth] Social verify unavailable, keeping a local profile:', e.message);
      }
    }

    return createLocalProfile(derivedName, socialLinks, {
      email,
      password,
      passwordIsDob: false,
    });
  };

  const quickStart = async () => {
    return createProfile(QUICK_START_NAME, { local: true });
  };

  const createGuestProfile = async () => {
    const kept = keepSingleGuestProfile(profiles || [], user?.id);
    const existing = existingGuestProfile(kept);
    if (existing) {
      if (kept.length !== (profiles || []).length) {
        await Storage.set(Storage.KEYS.PROFILES, kept);
        setProfiles(kept);
      }
      await Storage.set(Storage.KEYS.LAST_ACTIVE_ID, existing.id);
      setUser(existing);
      return existing;
    }
    const guest = createGuestPlaceholder();
    const updatedProfiles = [...(profiles || []), guest];
    await Storage.set(Storage.KEYS.PROFILES, updatedProfiles);
    await Storage.set(Storage.KEYS.LAST_ACTIVE_ID, guest.id);
    setProfiles(updatedProfiles);
    setUser(guest);
    return guest;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profiles,
        listedProfiles: listedRecentProfiles(profiles, pendingDeletions),
        loading,
        login,
        logout,
        endSessionForLogin,
        createProfile,
        deleteProfile,
        quickStart,
        createGuestProfile,
        autoUpgradeGuestToLocal,
        changeProfilePassword,
        renameProfile,
        identityAuthFields,
        backendUrl,
        setCustomBackendUrl,
      }}>
      {children}
    </AuthContext.Provider>
  );
};

export default AuthProvider;
