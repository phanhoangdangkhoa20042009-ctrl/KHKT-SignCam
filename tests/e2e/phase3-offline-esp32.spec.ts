import { test, expect } from '@playwright/test';

test.describe('Phase 3 - offline / WS ESP32 khong co thiet bi', () => {
  test('IoT diag khong co ESP32 phai bao STANDALONE_READY, khong bao KET NOI TOT', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/app/cai-dat');
    await page.locator('#btnSettingOpenIotDiag').click();
    await page.locator('#btnRunIotDiag').click();
    await expect(page.locator('#iotDiagResults')).toContainText('STANDALONE_READY', { timeout: 30000 });
    const res = await page.locator('#iotDiagResults').textContent().catch(() => '');
    console.log('P3_IOT_DIAG=' + res);
    expect(res).not.toContain('KẾT NỐI TỐT');
  });

  test('Ket noi ESP32 ws://192.168.4.1:81 khi khong co thiet bi phai timeout ma app khong crash', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/app/cai-dat');
    // btnSettingConnectEsp nam ngoai modal IoT (app.html:1392), khong mo modal truoc de tranh modal chan click.
    await page.locator('#btnSettingConnectEsp').click();
    await page.waitForTimeout(7000);
    await expect(page.locator('h2').first()).toBeVisible();
    const toast = await page.locator('#appToastText').textContent().catch(() => '');
    console.log('P3_ESP32_TOAST=' + toast);
    expect(toast).not.toContain('Đã kết nối ESP32');
  });
});
