import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  INetworkService,
  IStorageService,
  ISyncTransport,
  JobReadyCoreStore,
  SyncCoordinator,
  sessionFromProfile
} from '@jobready/core';
import NetInfo from '@react-native-community/netinfo';
import Constants from 'expo-constants';

export class ExpoStorageAdapter implements IStorageService {
  async getItem(key: string): Promise<string | null> {
    return AsyncStorage.getItem(key);
  }
  async setItem(key: string, value: string): Promise<void> {
    await AsyncStorage.setItem(key, value);
  }
  async removeItem(key: string): Promise<void> {
    await AsyncStorage.removeItem(key);
  }
  async clear(): Promise<void> {
    await AsyncStorage.clear();
  }
  async loadGlobal<T = any>(key: string): Promise<T | null> {
    const raw = await this.getItem(key);
    return raw ? JSON.parse(raw) : null;
  }
  async saveGlobal<T = any>(key: string, data: T): Promise<void> {
    await this.setItem(key, JSON.stringify(data));
  }
}

export const coreStore = new JobReadyCoreStore(new ExpoStorageAdapter());

export class ExpoHttpAdapter implements ISyncTransport {
  constructor(private getBaseUrl: () => string) {}

  private async request(path: string, token: string, method = 'GET', body?: unknown) {
    const res = await fetch(`${this.getBaseUrl()}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: body ? JSON.stringify(body) : undefined
    });
    if (!res.ok) throw new Error(`sync ${res.status}`);
    return res.json();
  }

  getManifest(token: string) {
    return this.request('/sync/manifest', token);
  }
  pushDocuments(token: string, items: unknown[]) {
    return this.request('/sync/push', token, 'POST', { items });
  }
  pullDocuments(token: string) {
    return this.request('/sync/resumes', token);
  }
}

export const expoNetwork: INetworkService = {
  isOnline: () => true,
  subscribe: (callback) => {
    const unsub = NetInfo.addEventListener((state) => {
      callback(Boolean(state.isConnected));
    });
    return () => unsub();
  }
};

export function createExpoCoordinator(getUser: () => any) {
  const extra = Constants.expoConfig?.extra || {};
  const getBaseUrl = () => extra.apiUrl || extra.backendUrl || 'http://localhost:8000';
  return new SyncCoordinator(
    coreStore,
    new ExpoHttpAdapter(getBaseUrl),
    expoNetwork,
    () => sessionFromProfile(getUser())
  );
}
