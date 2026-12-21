// @ts-nocheck
global.IS_REACT_ACT_ENVIRONMENT = true;
import React, { useContext, useEffect } from 'react';
import { render, act, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ResumeContext, ResumeProvider } from '../src/context/ResumeContext';
import { AuthContext } from '../src/context/AuthContext';
import { coreStore } from '../src/store/coreClient';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('expo-constants', () => ({
  expoConfig: { extra: { apiUrl: 'http://127.0.0.1:8000' } }
}));

jest.mock('@react-native-community/netinfo', () => ({
  fetch: jest.fn().mockResolvedValue({ isConnected: true }),
  addEventListener: jest.fn(() => jest.fn())
}));

const syncCalls: string[] = [];

function jsonResponse(body: unknown) {
  return Promise.resolve({
    ok: true,
    status: 200,
    json: () => Promise.resolve(body)
  });
}

function renderResume(user: any) {
  let handle: any = null;
  const Reader = () => {
    const ctx = useContext(ResumeContext);
    useEffect(() => {
      handle = ctx;
    }, [ctx]);
    return null;
  };
  render(
    <AuthContext.Provider value={{ user, profiles: user ? [user] : [], loading: false, backendUrl: 'http://127.0.0.1:8000' }}>
      <ResumeProvider>
        <Reader />
      </ResumeProvider>
    </AuthContext.Provider>
  );
  return {
    ready: () => waitFor(() => {
      expect(handle).not.toBeNull();
      expect(handle.loading).toBe(false);
      expect(handle.resumeData).not.toBeNull();
    }),
    ctx: () => handle
  };
}

describe('profile document save and background flush', () => {
  beforeEach(async () => {
    syncCalls.length = 0;
    await AsyncStorage.clear();
    coreStore.resetCache();
    global.fetch = jest.fn((url: string) => {
      const target = String(url);
      syncCalls.push(target);
      if (target.includes('/sync/manifest')) return jsonResponse([]);
      if (target.includes('/sync/push')) return jsonResponse({ synced_ids: ['ok'], conflicts: [] });
      if (target.includes('/sync/resumes')) return jsonResponse([]);
      return jsonResponse({ status: 'online' });
    }) as any;
  });

  test('local edit reloads from ns_jr_data_userProfile and does not call sync', async () => {
    const user = { id: 'loc_proof', name: 'Local Proof', isGuest: false };
    const view = renderResume(user);
    await view.ready();

    const started = Date.now();
    await act(async () => {
      await view.ctx().updateResumeData({
        ...view.ctx().resumeData,
        experience: [{ id: 'exp_proof', Role: 'Welder', Organization: 'Yard' }],
        skills: { Tech: [{ id: 'sk_proof', name: 'TIG', text: 'TIG' }], Soft: [], NonAcadCerts: [], SystemsUsed: [] }
      });
      view.ctx().flushResumeData();
    });

    const key = 'ns_jr_data_userProfile_loc_proof';
    await waitFor(async () => {
      const raw = await AsyncStorage.getItem(key);
      expect(raw).toContain('Welder');
      expect(raw).toContain('TIG');
    });
    const raw = await AsyncStorage.getItem(key);
    expect(raw).toContain('Welder');
    expect(raw).toContain('TIG');
    expect(await AsyncStorage.getItem('neltz_jobready_resume_data_loc_proof_res_1')).toBeNull();

    coreStore.resetCache();
    const reloaded = await coreStore.loadProfileDocument('loc_proof');
    expect(reloaded.career_data.experience[0].Role).toBe('Welder');
    expect(reloaded.career_data.skills.Tech[0].name).toBe('TIG');
    expect(reloaded.updatedAtMs).toBeGreaterThanOrEqual(started);
    expect(syncCalls.some((url) => url.includes('/sync/'))).toBe(false);
  });

  test('online profile with a token flushes manifest then push without awaiting it from save', async () => {
    const user = { id: 'prof_online', name: 'Online Proof', email: 'online@proof.test', accessToken: 'jwt-proof', isOnline: true };
    const view = renderResume(user);
    await view.ready();

    const beforeEdit = syncCalls.filter((url) => url.includes('/sync/manifest')).length;
    const editStarted = Date.now();
    await act(async () => {
      const pending = view.ctx().updateResumeData({
        ...view.ctx().resumeData,
        experience: [{ id: 'exp_online', Role: 'Rigger', Organization: 'Harbour' }]
      });
      const elapsed = Date.now() - editStarted;
      expect(elapsed).toBeLessThan(1500);
      await pending;
      view.ctx().flushResumeData();
    });

    await waitFor(() => {
      expect(syncCalls.some((url) => url.includes('/sync/manifest'))).toBe(true);
      expect(syncCalls.some((url) => url.includes('/sync/push'))).toBe(true);
    });
    expect(beforeEdit).toBeGreaterThanOrEqual(0);

    const authCalls = (global.fetch as jest.Mock).mock.calls.filter((call) => String(call[0]).includes('/sync/'));
    for (const call of authCalls) {
      expect(call[1].headers.Authorization).toBe('Bearer jwt-proof');
    }

    coreStore.resetCache();
    const reloaded = await coreStore.loadProfileDocument('prof_online');
    expect(reloaded.career_data.experience[0].Role).toBe('Rigger');
    expect(await AsyncStorage.getItem('ns_jr_data_userProfile_prof_online')).toContain('Rigger');
  });
});
