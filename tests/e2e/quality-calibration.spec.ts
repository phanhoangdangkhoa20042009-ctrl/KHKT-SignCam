import { test, expect } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';

/**
 * CALIBRATION — thu thap quality flags THAT tren camera may de hieu chinh nguong Quality Gate 3.
 *
 * YEU CAU: hay dua tay vao khung hinh camera khi spec chay (nhac nho in ra console).
 * Ket qua duoc in ra duoi dang CALIBRATION=... de dung lam baseline hieu chinh.
 */
test.describe('Quality Gate 3 - calibration voi camera that', () => {
  test('thu thap phan bo stability / edge proximity / cloth confusion', async ({ page }) => {
    test.setTimeout(180000);
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    await page.goto('/app/dich-pov', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#workspaceTranslate')).toBeVisible({ timeout: 60000 });

    // Cho MediaPipe nap xong model tay
    await page.waitForFunction(
      () => (window as any).app?.handEngine?.isReady === true,
      { timeout: 90000 }
    ).catch(() => {});

    console.log('CALIBRATION_HINT=' + JSON.stringify({
      message: 'Dua tay vao khung hinh camera trong ~20s de thu thap du lieu',
      cameraSource: await page.evaluate(() => {
        const app: any = (window as any).app;
        return app?.cameraMgr?.sourceType ?? null;
      })
    }));

    const stats: any = await page.evaluate(async (durationMs: number) => {
      const app: any = (window as any).app;
      const samples: any[] = [];
      const start = performance.now();
      let lastFrameIdx = -1;

      while (performance.now() - start < durationMs) {
        const flags = app?.lastQualityFlags;
        if (flags && flags.frameIdx !== lastFrameIdx) {
          lastFrameIdx = flags.frameIdx;
          const hands = [flags.leftHand, flags.rightHand].filter((h: any) => h && h.detected);
          samples.push({
            frameIdx: flags.frameIdx,
            overallQuality: flags.overallQuality,
            hands: hands.map((h: any) => ({
              stability: h.landmarkStability,
              edge: h.edgeProximity,
              cloth: h.clothConfusion,
              confidence: h.confidence
            })),
            blocked: typeof app._isFrameQualityBlocked === 'function'
              ? app._isFrameQualityBlocked(flags)
              : null
          });
        }
        await new Promise((r) => setTimeout(r, 50));
      }

      const allHands = samples.flatMap((s: any) => s.hands);
      const pct = (arr: number[], p: number) => {
        if (arr.length === 0) return null;
        const sorted = [...arr].sort((a, b) => a - b);
        return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
      };
      const stabilities = allHands.map((h: any) => h.stability);
      const edges = allHands.map((h: any) => h.edge);

      return {
        frames: samples.length,
        framesWithHand: samples.filter((s: any) => s.hands.length > 0).length,
        handDetectionRate: samples.length ? samples.filter((s: any) => s.hands.length > 0).length / samples.length : 0,
        blockedRate: samples.length
          ? samples.filter((s: any) => s.blocked === true).length / samples.length
          : 0,
        clothConfusionRate: allHands.length
          ? allHands.filter((h: any) => h.cloth).length / allHands.length
          : 0,
        stability: {
          p10: pct(stabilities, 10), p50: pct(stabilities, 50), p90: pct(stabilities, 90),
          min: stabilities.length ? Math.min(...stabilities) : null,
          max: stabilities.length ? Math.max(...stabilities) : null
        },
        edgeProximity: {
          p50: pct(edges, 50), p90: pct(edges, 90),
          max: edges.length ? Math.max(...edges) : null
        },
        confidence: {
          min: allHands.length ? Math.min(...allHands.map((h: any) => h.confidence)) : null
        }
      };
    }, 20000);

    console.log('CALIBRATION=' + JSON.stringify(stats));
    console.log('CALIBRATION_PAGE_ERRORS=' + JSON.stringify(pageErrors.filter((e) => !/MIXED_CONTENT/i.test(e))));

    // Luu mau ve data/quality_calibration_samples.json de hieu chinh nguong offline duoc
    const rawSamples: any[] = await page.evaluate(() => {
      const app: any = (window as any).app;
      const out: any[] = [];
      const flags = app?.lastQualityFlags;
      if (flags) {
        out.push({
          frameIdx: flags.frameIdx,
          overallQuality: flags.overallQuality,
          leftHand: flags.leftHand,
          rightHand: flags.rightHand
        });
      }
      return out;
    });

    const recommendation = {
      currentBlockThreshold: 0.35,
      note: 'Dung cho: cu chay nhanh deu huong (stability ~0.6) van duoc phep; tay rung dao huong (~0.13) bi chan',
      measuredOnRealHand: stats.framesWithHand > 0,
      action: stats.framesWithHand === 0
        ? 'CHUA DUOC DO - can nguoi dua tay vao khung hinh khi chay spec nay'
        : (stats.blockedRate > 0.25
            ? 'blockedRate > 0.25 - nen tang nguong chan len'
            : 'nguong hien tai 0.35 phu hop voi du lieu that')
    };

    const payload = {
      capturedAt: new Date().toISOString(),
      device: 'host-webcam (USB2.0 HD UVC WebCam)',
      durationMs: 20000,
      stats,
      recommendation,
      samples: rawSamples
    };
    const outPath = resolve(process.cwd(), 'data/quality_calibration_samples.json');
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf8');
    console.log('CALIBRATION_SAVED=' + outPath);
    console.log('CALIBRATION_RECOMMENDATION=' + JSON.stringify(recommendation));

    // Kiem chung xac dinh tren CHINH app dang chay: bom 3 ho so chuyen dong vao quality checker that
    // va kiem tra quyet dinh chan cua Quality Gate 3 khop voi bang mau da hieu chinh.
    const synthetic: any = await page.evaluate(() => {
      const app: any = (window as any).app;
      const checker = app?.handEngine?.getFrameQualityChecker?.();
      if (!checker) return { skipped: true };
      const mk = (x: number, y = 0.5) => {
        const lm: any[] = [{ x, y, z: 0 }];
        for (let f = 0; f < 5; f++) {
          const bx = x + (f - 2) * 0.035;
          const by = y - 0.09;
          lm.push({ x: bx, y: by, z: 0 });
          lm.push({ x: bx, y: by - 0.04, z: 0 });
          lm.push({ x: bx, y: by - 0.07, z: 0 });
          lm.push({ x: bx, y: by - 0.10, z: 0 });
        }
        return lm;
      };
      const run = (xs: number[]) => {
        checker.reset();
        let flags: any = null;
        xs.forEach((x, i) => {
          flags = checker.checkFrame(i, 1000 + i * 33, mk(x), null, null, 640, 480);
        });
        return {
          stability: flags.leftHand.landmarkStability,
          blocked: typeof app._isFrameQualityBlocked === 'function'
            ? app._isFrameQualityBlocked(flags)
            : null
        };
      };
      return {
        skipped: false,
        still: run([0.5, 0.5]),
        fastSmooth: run([0.5, 0.54]),
        jitter: run([0.5, 0.52, 0.48, 0.52])
      };
    });

    console.log('CALIBRATION_SYNTHETIC=' + JSON.stringify(synthetic));

    // Khong co loi JS nghiem trong
    expect(pageErrors.filter((e) => !/MIXED_CONTENT/i.test(e))).toHaveLength(0);
    // Co thu thap duoc frame (vong loop phai chay)
    expect(stats.frames).toBeGreaterThan(0);
    // Frame KHONG co tay thi KHONG duoc chan (pipeline van chay binh thuong)
    expect(stats.blockedRate).toBe(0);
    // Neu co tay trong khung: cloth confusion phai rat thap va pha ban >= 60% (khong chan o qua)
    if (stats.framesWithHand > 0) {
      expect(stats.clothConfusionRate).toBeLessThan(0.2);
      expect(stats.blockedRate).toBeLessThan(0.4);
    }
    // Quyet dinh chan dung bang mau hieu chinh ( tren app that dang chay)
    if (!synthetic.skipped) {
      expect(synthetic.still.blocked).toBe(false);
      expect(synthetic.fastSmooth.blocked).toBe(false);
      expect(synthetic.jitter.blocked).toBe(true);
    }
  });
});
