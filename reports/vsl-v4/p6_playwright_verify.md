# VSL v4 Phase 6 — Final Pytest + Playwright Verification Report

- **Verifier:** `v4-p6-pw-verifier` (Read-only on source/test/android/firmware files)
- **Date (UTC):** 2026-12-14
- **Workspace:** `c:\Users\ADMIN\Downloads\KHKT-SignCam`
- **Overall Result:** **PASS** (Pytest `186 passed, 3 skipped, 0 failed`; Playwright Core `14/14 passed`; Playwright Mobile 360x640 Audit `9/9 passed`; `PORT_5173_CLEAN`)

---

## 1. Final Python Test Suite (`pytest`)

**Command:**
```powershell
.\.venv\Scripts\pytest.exe src\khkt_signcam\ tests\test_esp32_bridge_token_proxy.py -q
```

**Requirement:** `>= 158 passed, 0 failed`  
**Observed:** `186 passed, 3 skipped, 49 warnings in 56.77s` (Exit code: `0`) — **PASS**

### Verbatim Output

```text
..................sss................................................... [ 38%]
........................................................................ [ 76%]
.............................................                            [100%]
============================== warnings summary ===============================
src/khkt_signcam/tests/test_mouthnet.py::test_mouthnet_onnx_export
  C:\Users\ADMIN\Downloads\KHKT-SignCam\src\khkt_signcam\tests\test_mouthnet.py:58: DeprecationWarning: You are using the legacy TorchScript-based ONNX export. Starting in PyTorch 2.9, the new torch.export-based ONNX exporter has become the default. Learn more about the new export logic: https://docs.pytorch.org/docs/stable/onnx_export.html. For exporting control flow: https://pytorch.org/tutorials/beginner/onnx/export_control_flow_model_to_onnx_tutorial.html
    torch.onnx.export(

src/khkt_signcam/tests/test_mouthnet.py::test_mouthnet_onnx_export
src/khkt_signcam/tests/test_online_vsl_pipeline.py::test_run_backtest_on_arrays_with_temp_onnx
src/khkt_signcam/tests/test_online_vsl_pipeline.py::test_train_signnet_rejects_test_as_val_and_uses_disjoint_val
src/khkt_signcam/tests/test_online_vsl_pipeline.py::test_finetune_gate1_gate2_and_paired_onnx_manifest
src/khkt_signcam/tests/test_online_vsl_pipeline.py::test_finetune_gate1_gate2_and_paired_onnx_manifest
src/khkt_signcam/tests/test_online_vsl_pipeline.py::test_export_signnet_bundle_parity_standalone
src/khkt_signcam/tests/test_onnx_export_and_quantization.py::test_export_and_quantize_pipeline
src/khkt_signcam/tests/test_onnx_export_and_quantization.py::test_fp32_vs_int8_output_consistency
src/khkt_signcam/tests/test_signnet.py::test_signnet_onnx_export_and_inference
  C:\Users\ADMIN\Downloads\KHKT-SignCam\.venv\Lib\site-packages\torch\onnx\_internal\torchscript_exporter\utils.py:218: DeprecationWarning: The feature will be removed. Please remove usage of this function
    setup_onnx_logging(verbose) as log_ctx,

src/khkt_signcam/tests/test_mouthnet.py::test_mouthnet_onnx_export
src/khkt_signcam/tests/test_online_vsl_pipeline.py::test_run_backtest_on_arrays_with_temp_onnx
src/khkt_signcam/tests/test_online_vsl_pipeline.py::test_train_signnet_rejects_test_as_val_and_uses_disjoint_val
src/khkt_signcam/tests/test_online_vsl_pipeline.py::test_finetune_gate1_gate2_and_paired_onnx_manifest
src/khkt_signcam/tests/test_online_vsl_pipeline.py::test_export_signnet_bundle_parity_standalone
src/khkt_signcam/tests/test_onnx_export_and_quantization.py::test_export_and_quantize_pipeline
src/khkt_signcam/tests/test_onnx_export_and_quantization.py::test_fp32_vs_int8_output_consistency
src/khkt_signcam/tests/test_signnet.py::test_signnet_onnx_export_and_inference
  C:\Users\ADMIN\Downloads\KHKT-SignCam\.venv\Lib\site-packages\torch\nn\modules\rnn.py:328: TracerWarning: Converting a tensor to a Python boolean might cause the trace to be incorrect. We can't record the data flow of Python values, so this value will be treated as a constant in the future. This means that the trace might not generalize to other inputs!
    if self.input_size != input.size(-1):

src/khkt_signcam/tests/test_mouthnet.py::test_mouthnet_onnx_export
src/khkt_signcam/tests/test_online_vsl_pipeline.py::test_run_backtest_on_arrays_with_temp_onnx
src/khkt_signcam/tests/test_online_vsl_pipeline.py::test_train_signnet_rejects_test_as_val_and_uses_disjoint_val
src/khkt_signcam/tests/test_online_vsl_pipeline.py::test_finetune_gate1_gate2_and_paired_onnx_manifest
src/khkt_signcam/tests/test_online_vsl_pipeline.py::test_export_signnet_bundle_parity_standalone
src/khkt_signcam/tests/test_onnx_export_and_quantization.py::test_export_and_quantize_pipeline
src/khkt_signcam/tests/test_onnx_export_and_quantization.py::test_fp32_vs_int8_output_consistency
src/khkt_signcam/tests/test_signnet.py::test_signnet_onnx_export_and_inference
  C:\Users\ADMIN\Downloads\KHKT-SignCam\.venv\Lib\site-packages\torch\nn\modules\rnn.py:361: TracerWarning: Converting a tensor to a Python boolean might cause the trace to be incorrect. We can't record the data flow of Python values, so this value will be treated as a constant in the future. This means that the trace might not generalize to other inputs!
    if hx.size() != expected_hidden_size:

src/khkt_signcam/tests/test_mouthnet.py::test_mouthnet_onnx_export
src/khkt_signcam/tests/test_onnx_export_and_quantization.py::test_export_and_quantize_pipeline
src/khkt_signcam/tests/test_onnx_export_and_quantization.py::test_fp32_vs_int8_output_consistency
  C:\Users\ADMIN\Downloads\KHKT-SignCam\.venv\Lib\site-packages\torch\onnx\_internal\torchscript_exporter\symbolic_opset9.py:4604: UserWarning: Exporting a model to ONNX with a batch_size other than 1, with a variable length with GRU can cause an error when running the ONNX model with a different batch size. Make sure to save the model with a batch size of 1, or define the initial states (h0/c0) as inputs of the model. 
    return _generic_rnn(

src/khkt_signcam/tests/test_online_vsl_pipeline.py::test_run_backtest_on_arrays_with_temp_onnx
  C:\Users\ADMIN\Downloads\KHKT-SignCam\src\khkt_signcam\tests\test_online_vsl_pipeline.py:184: DeprecationWarning: You are using the legacy TorchScript-based ONNX export. Starting in PyTorch 2.9, the new torch.export-based ONNX exporter has become the default. Learn more about the new export logic: https://docs.pytorch.org/docs/stable/onnx_export.html. For exporting control flow: https://pytorch.org/tutorials/beginner/onnx/export_control_flow_model_to_onnx_tutorial.html
    torch.onnx.export(

src/khkt_signcam/tests/test_online_vsl_pipeline.py::test_run_backtest_on_arrays_with_temp_onnx
src/khkt_signcam/tests/test_online_vsl_pipeline.py::test_train_signnet_rejects_test_as_val_and_uses_disjoint_val
src/khkt_signcam/tests/test_online_vsl_pipeline.py::test_finetune_gate1_gate2_and_paired_onnx_manifest
src/khkt_signcam/tests/test_online_vsl_pipeline.py::test_export_signnet_bundle_parity_standalone
src/khkt_signcam/tests/test_signnet.py::test_signnet_onnx_export_and_inference
  C:\Users\ADMIN\Downloads\KHKT-SignCam\.venv\Lib\site-packages\torch\onnx\_internal\torchscript_exporter\symbolic_opset9.py:4496: UserWarning: Exporting a model to ONNX with a batch_size other than 1, with a variable length with LSTM can cause an error when running the ONNX model with a different batch size. Make sure to save the model with a batch size of 1, or define the initial states (h0/c0) as inputs of the model. 
    return _generic_rnn(

src/khkt_signcam/tests/test_online_vsl_pipeline.py::test_train_signnet_rejects_test_as_val_and_uses_disjoint_val
  C:\Users\ADMIN\Downloads\KHKT-SignCam\src\khkt_signcam\ml\train_signnet.py:427: DeprecationWarning: You are using the legacy TorchScript-based ONNX export. Starting in PyTorch 2.9, the new torch.export-based ONNX exporter has become the default. Learn more about the new export logic: https://docs.pytorch.org/docs/stable/onnx_export.html. For exporting control flow: https://pytorch.org/tutorials/beginner/onnx/export_control_flow_model_to_onnx_tutorial.html
    torch.onnx.export(

src/khkt_signcam/tests/test_online_vsl_pipeline.py::test_finetune_gate1_gate2_and_paired_onnx_manifest
  C:\Users\ADMIN\Downloads\KHKT-SignCam\src\khkt_signcam\ml\finetune_online_vsl.py:387: DeprecationWarning: You are using the legacy TorchScript-based ONNX export. Starting in PyTorch 2.9, the new torch.export-based ONNX exporter has become the default. Learn more about the new export logic: https://docs.pytorch.org/docs/stable/onnx_export.html. For exporting control flow: https://pytorch.org/tutorials/beginner/onnx/export_control_flow_model_to_onnx_tutorial.html
    torch.onnx.export(

src/khkt_signcam/tests/test_online_vsl_pipeline.py::test_finetune_gate1_gate2_and_paired_onnx_manifest
src/khkt_signcam/tests/test_online_vsl_pipeline.py::test_export_signnet_bundle_parity_standalone
  C:\Users\ADMIN\Downloads\KHKT-SignCam\src\khkt_signcam\models\vsl_onnx_exporter.py:67: DeprecationWarning: You are using the legacy TorchScript-based ONNX export. Starting in PyTorch 2.9, the new torch.export-based ONNX exporter has become the default. Learn more about the new export logic: https://docs.pytorch.org/docs/stable/onnx_export.html. For exporting control flow: https://pytorch.org/tutorials/beginner/onnx/export_control_flow_model_to_onnx_tutorial.html
    torch.onnx.export(

src/khkt_signcam/tests/test_onnx_export_and_quantization.py::test_export_and_quantize_pipeline
src/khkt_signcam/tests/test_onnx_export_and_quantization.py::test_fp32_vs_int8_output_consistency
  C:\Users\ADMIN\Downloads\KHKT-SignCam\src\khkt_signcam\models\vsl_onnx_exporter.py:107: DeprecationWarning: You are using the legacy TorchScript-based ONNX export. Starting in PyTorch 2.9, the new torch.export-based ONNX exporter has become the default. Learn more about the new export logic: https://docs.pytorch.org/docs/stable/onnx_export.html. For exporting control flow: https://pytorch.org/tutorials/beginner/onnx/export_control_flow_model_to_onnx_tutorial.html
    torch.onnx.export(

src/khkt_signcam/tests/test_signnet.py::test_signnet_onnx_export_and_inference
  C:\Users\ADMIN\Downloads\KHKT-SignCam\src\khkt_signcam\tests\test_signnet.py:77: DeprecationWarning: You are using the legacy TorchScript-based ONNX export. Starting in PyTorch 2.9, the new torch.export-based ONNX exporter has become the default. Learn more about the new export logic: https://docs.pytorch.org/docs/stable/onnx_export.html. For exporting control flow: https://pytorch.org/tutorials/beginner/onnx/export_control_flow_model_to_onnx_tutorial.html
    torch.onnx.export(

src/khkt_signcam/tests/test_vsl_curriculum_scheduler.py::test_trainer_fast_dev_run
src/khkt_signcam/tests/test_vsl_lightning.py::test_fast_dev_run_with_trainer
  C:\Users\ADMIN\Downloads\KHKT-SignCam\.venv\Lib\site-packages\pytorch_lightning\utilities\_pytree.py:21: `isinstance(treespec, LeafSpec)` is deprecated, use `isinstance(treespec, TreeSpec) and treespec.is_leaf()` instead.

src/khkt_signcam/tests/test_vsl_curriculum_scheduler.py::test_trainer_fast_dev_run
src/khkt_signcam/tests/test_vsl_lightning.py::test_fast_dev_run_with_trainer
  C:\Users\ADMIN\Downloads\KHKT-SignCam\.venv\Lib\site-packages\pytorch_lightning\trainer\connectors\data_connector.py:434: The 'train_dataloader' does not have many workers which may be a bottleneck. Consider increasing the value of the `num_workers` argument` to `num_workers=11` in the `DataLoader` to improve performance.

src/khkt_signcam/tests/test_vsl_lightning.py::test_vsl_lightning_module_step
src/khkt_signcam/tests/test_vsl_signnet2.py::test_signnet2_training_step
  C:\Users\ADMIN\Downloads\KHKT-SignCam\.venv\Lib\site-packages\pytorch_lightning\core\module.py:451: You are trying to `self.log()` but the `self.trainer` reference is not registered on the model yet. This is most likely because the model hasn't been passed to the `Trainer`

src/khkt_signcam/tests/test_vsl_lightning.py::test_fast_dev_run_with_trainer
  C:\Users\ADMIN\Downloads\KHKT-SignCam\.venv\Lib\site-packages\pytorch_lightning\trainer\connectors\data_connector.py:434: The 'val_dataloader' does not have many workers which may be a bottleneck. Consider increasing the value of the `num_workers` argument` to `num_workers=11` in the `DataLoader` to improve performance.

-- Docs: https://docs.pytest.org/en/stable/how-to/capture-warnings.html
186 passed, 3 skipped, 49 warnings in 56.77s
```

---

## 2. Vite Dev Server Lifecycle & Playwright E2E Verification

### Vite Startup, Warmup, and Cleanup

- Started Vite via `node .\node_modules\vite\bin\vite.js --host 0.0.0.0 --port 5173 --strictPort` (`VITE_PID=65216`) inside a PowerShell `try / finally` block.
- Confirmed `http://127.0.0.1:5173/app.html` returned HTTP `200` on attempt 1.
- Warmed `http://127.0.0.1:5173/app/dich-pov` (HTTP `200`, `143644` bytes) and `http://127.0.0.1:5173/src/main.js` (HTTP `200`, `86344` bytes).
- Stopped `VITE_PID=65216` in `finally` and verified port `5173` has zero listeners (`PORT_5173_CLEAN`).

### Suite 1: `routes.spec.ts` + `mode-switching.spec.ts` + `e6-toast-360.spec.ts`

**Command:**
```powershell
npx playwright test tests/e2e/routes.spec.ts tests/e2e/mode-switching.spec.ts tests/e2e/e6-toast-360.spec.ts --workers=1 --reporter=list
```

**Result:** `14 passed (2.5m)` (`SUITE1_EXIT=0`) — **PASS**

### Suite 2: Mobile Android Emulation Audit (`360x640` across all 9 pages)

**Command:**
```powershell
npx playwright test tests/e2e/responsive.spec.ts --grep 'audit \[360x640\]' --workers=1 --reporter=list
```
*(Note: In Windows PowerShell 5.1, single-quoted `'audit \[360x640\]'` passes literal `audit \[360x640\]` to Playwright's RegExp matcher, matching all 9 `audit [360x640]` tests.)*

**Result:** `9 passed (41.7s)` (`SUITE2_EXIT=0`) — **PASS (ZERO Mobile UX regressions across all 9 pages: `ovf=0px`, `ovl=0`, `occ=0`, `touch<44=0`, `blind<56=0`, `font<12=0`, `sub<18=0`, `pErr=0`)**

### Verbatim Combined Output (Vite + Suite 1 + Suite 2 + Cleanup)

```text
=== START VITE ===
VITE_PID=65216
READY_APP_HTML_HTTP=200 (attempt 1)
=== WARM ROUTES ===
WARM_DICH_POV_HTTP=200 bytes=143644
WARM_MAIN_JS_HTTP=200 bytes=86344
=== PLAYWRIGHT SUITE 1: routes + mode-switching + e6-toast-360 ===

Running 14 tests using 1 worker

E6_TOAST_HEARING text=⚠️ Không thể kích hoạt microphone. Vui lòng cấp quyền truy cập mic. visible=0
  ok  1 tests\e2e\e6-toast-360.spec.ts:4:3 › E6 - toast camera khong vo layout o 360px va khong hien o mode khong can camera › tro-thinh 360px khong hien toast loi camera (1.2m)
E6_TOAST_SETTINGS text=Thông báo hệ thống
  ok  2 tests\e2e\e6-toast-360.spec.ts:15:3 › E6 - toast camera khong vo layout o 360px va khong hien o mode khong can camera › cai-dat 360px khong hien toast loi camera (5.4s)
E6_TOAST_POV box={"x":12,"y":537.21875,"width":336,"height":42.78125}
  ok  3 tests\e2e\e6-toast-360.spec.ts:25:3 › E6 - toast camera khong vo layout o 360px va khong hien o mode khong can camera › dich-pov 360px toast khong thanh khoi tron che man hinh (5.6s)
Mode pov-speak: 1003ms
Mode pov-avatar: 1669ms
Mode observer: 1694ms
Mode learn: 1767ms
Mode speech-tutor: 3544ms
Mode blind: 3760ms
Mode hearing: 1151ms
Mode settings: 1009ms
  ok  4 tests\e2e\mode-switching.spec.ts:3:1 › 8 mode switching — no crash, no memory leak (22.1s)
  ok  5 tests\e2e\routes.spec.ts:4:3 › SignCam live routes › dich-pov mo dung workspaceTranslate (4.7s)
  ok  6 tests\e2e\routes.spec.ts:9:3 › SignCam live routes › hoc-ky-hieu mo workspaceTutor va co it nhat 24 bai ky hieu (6.0s)
  ok  7 tests\e2e\routes.spec.ts:17:3 › SignCam live routes › luyen-phat-am mo workspaceSpeechTutor va co it nhat 46 bai qua >= 5 category (14.6s)
  ok  8 tests\e2e\routes.spec.ts:41:3 › SignCam live routes › dan-duong-khiem-thi mo dung workspaceBlind (2.2s)
  ok  9 tests\e2e\routes.spec.ts:46:3 › SignCam live routes › robot-avatar mo dung workspaceAvatarHero (2.1s)
  ok 10 tests\e2e\routes.spec.ts:51:3 › SignCam live routes › quan-sat-doi-dien mo dung workspaceTranslate (2.1s)
  ok 11 tests\e2e\routes.spec.ts:56:3 › SignCam live routes › tro-thinh mo dung workspaceHearing (2.1s)
  ok 12 tests\e2e\routes.spec.ts:61:3 › SignCam live routes › cai-dat mo dung workspaceSettings va hien thi huong dan PWA + ESP32-S3 khong bi modal chan (2.5s)
  ok 13 tests\e2e\routes.spec.ts:72:3 › SignCam live routes › robot-avatar va dich-pov khong bi mixedContentNoticeModal chan (2.4s)
  ok 14 tests\e2e\routes.spec.ts:79:3 › SignCam live routes › spa cung co huong dan PWA & ESP32-S3 trong Cai dat (3.2s)

  14 passed (2.5m)
SUITE1_EXIT=0
=== PLAYWRIGHT SUITE 2: responsive audit [360x640] ===

Running 9 tests using 1 worker

AUDIT | landing      | 360x640  | ovf=0px(iw=360,off=0) | ovl=0(bot=0) | occ=0 | touch<44=0 | font<12=0 | sub<18=0 | pErr=0
  ok 1 tests\e2e\responsive.spec.ts:84:7 › Matrix 360x640 (mobile) › audit [360x640] landing (/) (2.2s)
AUDIT | pov-speak    | 360x640  | ovf=0px(iw=360,off=0) | ovl=0(bot=0) | occ=0 | touch<44=0 | font<12=0 | sub<18=0 | pErr=0
  ok 2 tests\e2e\responsive.spec.ts:84:7 › Matrix 360x640 (mobile) › audit [360x640] pov-speak (/app/dich-pov) (3.5s)
AUDIT | pov-avatar   | 360x640  | ovf=0px(iw=360,off=0) | ovl=0(bot=0) | occ=0 | touch<44=0 | font<12=0 | sub<18=0 | pErr=0
  ok 3 tests\e2e\responsive.spec.ts:84:7 › Matrix 360x640 (mobile) › audit [360x640] pov-avatar (/app/robot-avatar) (4.8s)
AUDIT | observer     | 360x640  | ovf=0px(iw=360,off=0) | ovl=0(bot=0) | occ=0 | touch<44=0 | font<12=0 | sub<18=0 | pErr=0
  ok 4 tests\e2e\responsive.spec.ts:84:7 › Matrix 360x640 (mobile) › audit [360x640] observer (/app/quan-sat-doi-dien) (4.0s)
AUDIT | learn        | 360x640  | ovf=0px(iw=360,off=0) | ovl=0(bot=0) | occ=0 | touch<44=0 | font<12=0 | sub<18=0 | pErr=0
  ok 5 tests\e2e\responsive.spec.ts:84:7 › Matrix 360x640 (mobile) › audit [360x640] learn (/app/hoc-ky-hieu) (4.1s)
AUDIT | speech-tutor | 360x640  | ovf=0px(iw=360,off=0) | ovl=0(bot=0) | occ=0 | touch<44=0 | font<12=0 | sub<18=0 | pErr=0
  ok 6 tests\e2e\responsive.spec.ts:84:7 › Matrix 360x640 (mobile) › audit [360x640] speech-tutor (/app/luyen-phat-am) (4.8s)
AUDIT | blind        | 360x640  | ovf=0px(iw=360,off=0) | ovl=0(bot=0) | occ=0 | touch<44=0 | blind<56=0 | font<12=0 | sub<18=0 | pErr=0
  ok 7 tests\e2e\responsive.spec.ts:84:7 › Matrix 360x640 (mobile) › audit [360x640] blind (/app/dan-duong-khiem-thi) (3.6s)
AUDIT | hearing      | 360x640  | ovf=0px(iw=360,off=0) | ovl=0(bot=0) | occ=0 | touch<44=0 | font<12=0 | sub<18=0 | pErr=0
  ok 8 tests\e2e\responsive.spec.ts:84:7 › Matrix 360x640 (mobile) › audit [360x640] hearing (/app/tro-thinh) (3.4s)
AUDIT | settings     | 360x640  | ovf=0px(iw=360,off=0) | ovl=0(bot=0) | occ=0 | touch<44=0 | font<12=0 | sub<18=0 | pErr=0
  ok 9 tests\e2e\responsive.spec.ts:84:7 › Matrix 360x640 (mobile) › audit [360x640] settings (/app/cai-dat) (3.5s)

  9 passed (41.7s)
SUITE2_EXIT=0
=== CLEANUP VITE ===
STOPPED_VITE_PID=65216
PORT_5173_CLEAN
FINAL_EXIT_CODES: SUITE1=0 SUITE2=0
```
