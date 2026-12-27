import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  SignCamLocalDB,
  EdgeDatabaseClient,
  normalizeLocalEdgeHttpBase,
} from '../../../src/data/edgeDatabaseClient.js';
import { DatasetStore } from '../../../src/data/datasetStore.js';
import { Rpi4EdgeController, isAllowedRpi4Host } from '../../../src/hardware/rpi4Controller.js';

describe('Phase 2: Frontend IndexedDB + RPi4B OV5647 SQLite Sync & Controller', () => {
  beforeEach(() => {
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
  });

  it('enforces KHKT Local-Only security boundary on Edge host URLs', () => {
    expect(isAllowedRpi4Host('192.168.4.1')).toBe(true);
    expect(isAllowedRpi4Host('signcam.local')).toBe(true);
    expect(isAllowedRpi4Host('127.0.0.1')).toBe(true);
    expect(isAllowedRpi4Host('8.8.8.8')).toBe(false);
    expect(isAllowedRpi4Host('evil.example.com')).toBe(false);

    expect(normalizeLocalEdgeHttpBase('192.168.4.1')).toBe('http://192.168.4.1');
    expect(normalizeLocalEdgeHttpBase('signcam.local:8080')).toBe('http://signcam.local:8080');
    expect(() => normalizeLocalEdgeHttpBase('https://api.external-cloud.io')).toThrow(/cục bộ|local/i);
  });

  it('persists sign samples, lessons, and sessions in SignCamLocalDB and wipes sessions cleanly', async () => {
    const localDb = new SignCamLocalDB({ forceMemoryFallback: true });
    const seq = Array.from({ length: 35 }, () => Array(162).fill(0.12));

    await localDb.putSignSample({
      id: 'idb_pov_chao_1',
      label: 'chao_ban',
      title: 'Xin chào',
      cameraView: 'pov',
      updated_at_ms: 12345,
      sequence: seq,
    });

    const povSamples = await localDb.getSignSamples('pov');
    expect(povSamples).toHaveLength(1);
    expect(povSamples[0].label).toBe('chao_ban');

    await localDb.putLessons([
      { id: 'lesson_chao', sign_key: 'chao_ban', title_vi: 'Xin chào', youtube_id: 'YSPRe4TeTxw' },
    ]);
    expect(await localDb.getLessons()).toHaveLength(1);

    await localDb.addSession({ mode: 'pov', sentence_vi: 'Xin chào bạn', confidence: 0.96 });
    expect(await localDb.getSessions()).toHaveLength(1);
    await localDb.clearSessions();
    expect(await localDb.getSessions()).toHaveLength(0);
  });

  it('synchronizes DatasetStore custom samples bidirectionally with RPi4 Edge SQLite API', async () => {
    const localDb = new SignCamLocalDB({ forceMemoryFallback: true });
    const seqLocal = Array.from({ length: 35 }, () => Array(162).fill(0.25));
    const seqRemote = Array.from({ length: 35 }, () => Array(162).fill(0.42));

    const mockFetch = vi.fn(async (url, init) => {
      expect(String(url)).toBe('http://192.168.4.1/api/signs/sync');
      const body = JSON.parse(init.body);
      expect(body.mode).toBe('pov');
      expect(body.samples.length).toBeGreaterThanOrEqual(6); // 6x augmentation from addSampleWithAugmentation
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            ok: true,
            accepted: body.samples.length,
            skipped_older: 0,
            synced_at_ms: 99999,
            server_samples: [
              ...body.samples,
              {
                id: 'rpi4_ov5647_remote_1',
                label: 'can_nuoc',
                title: 'Muốn uống nước',
                spokenVi: 'Tôi muốn uống nước',
                cameraView: 'pov',
                isCustom: true,
                updated_at_ms: 88888,
                sequence: seqRemote,
              },
            ],
          };
        },
      };
    });

    const client = new EdgeDatabaseClient({ localDb, fetchImpl: mockFetch });
    const store = new DatasetStore('dataset_pov');
    store.attachEdgeClient(client);
    store.addSampleWithAugmentation('cam_on', 'Cảm ơn', seqLocal, { spokenVi: 'Cảm ơn bạn' });

    const syncReport = await store.syncWithEdgeBackend('192.168.4.1');
    expect(syncReport.ok).toBe(true);
    expect(syncReport.accepted).toBe(6);
    expect(store.getSamples().some((s) => s.id === 'rpi4_ov5647_remote_1')).toBe(true);

    const persisted = await localDb.getSignSamples('pov');
    expect(persisted.some((s) => s.id === 'rpi4_ov5647_remote_1')).toBe(true);
  });

  it('connects Rpi4EdgeController to port 81 /ws and builds OV5647 /snap & API endpoints', () => {
    const ctrl = new Rpi4EdgeController();
    expect(ctrl.boardModel).toBe('Raspberry Pi 4 Model B (4GB RAM)');
    expect(ctrl.cameraSensor).toBe('OV5647 (5MP MIPI CSI-2)');
    expect(ctrl.defaultWsPort).toBe(81);
    expect(ctrl.buildWsUrl('192.168.4.1')).toBe('ws://192.168.4.1:81/ws');
    expect(ctrl.buildHttpUrl('192.168.4.1', '/snap')).toBe('http://192.168.4.1/snap');
  });
});
