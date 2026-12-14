/**
 * Chức năng duy nhất: Façade gắn toàn bộ sự kiện DOM toàn cục (điều hướng sidebar/mobile,
 * giao diện/cỡ chữ, điều khiển Robot Avatar, Luyện phát âm, Camera/Loa, xoay màn hình TFT ST7735,
 * hộp thoại Studio/Cài đặt/IoT, bàn phím ảo/phím tắt và vòng đời Android) bằng cách ủy quyền
 * cho các submodule tách bạch trong `src/app/ui/events/`.
 * Đầu vào: Instance `app` (SignCamApp) chứa `dom`, các controller chuyên trách và phương thức điều phối.
 * Đầu ra: Class `GlobalEventBinder` giữ nguyên toàn bộ API công khai và các phương thức `_bind*` trên prototype.
 * Phụ thuộc: `src/ui/a11y/focusTrap.js` và các submodule trong `src/app/ui/events/`.
 */

import { initModalFocusTraps } from '../../ui/a11y/focusTrap.js';
import {
  bindMobileAndNavigation,
  bindDisplayAndTheme,
  bindAvatarHeroControls,
  bindSpeechTutorControls
} from './events/navigationAndThemeEvents.js';
import {
  bindCameraAndAudioControls,
  bindEsp32TftRotation,
  bindIotDiagnostics,
  checkSoftApNetworkHint,
  bindSoftApNetworkHint
} from './events/cameraAndHardwareEvents.js';
import {
  bindTranslationAndDialogueControls,
  bindModalsAndTutorControls
} from './events/workspaceAndModalEvents.js';
import {
  isShortcutBlockedElement,
  isEditableElement,
  isInteractiveElement,
  bindVirtualKeyboardHandling,
  bindMobileStatusMirror,
  bindMobileTranslateModeSwitch,
  bindMobileDualPaneTabs,
  bindMobileCollapseGroups,
  bindKeyboardShortcuts
} from './events/mobileAndKeyboardEvents.js';
import {
  isModalOpen,
  handleAndroidBack,
  bindAndroidBackNavigation,
  handleAndroidAppLifecycle,
  bindAndroidAppLifecycle
} from './events/androidLifecycleEvents.js';

export class GlobalEventBinder {
  constructor(app) {
    this.app = app;
  }

  bindAll() {
    this._bindMobileAndNavigation();
    this._bindDisplayAndTheme();
    this._bindAvatarHeroControls();
    this._bindSpeechTutorControls();
    this._bindCameraAndAudioControls();
    this._bindEsp32TftRotation();
    this._bindTranslationAndDialogueControls();
    this._bindModalsAndTutorControls();
    this._bindIotDiagnostics();
    this._bindVirtualKeyboardHandling();
    this._bindMobileStatusMirror();
    this._bindMobileTranslateModeSwitch();
    this._bindMobileDualPaneTabs();
    this._bindMobileCollapseGroups();
    this._bindKeyboardShortcuts();
    this._bindAndroidBackNavigation();
    this._bindAndroidAppLifecycle();
    this._bindSoftApNetworkHint();
    if (!this._modalFocusTraps) {
      this._modalFocusTraps = initModalFocusTraps();
    }
  }

  _bindMobileAndNavigation() {
    bindMobileAndNavigation(this.app);
  }

  _bindDisplayAndTheme() {
    bindDisplayAndTheme(this.app);
  }

  _bindAvatarHeroControls() {
    bindAvatarHeroControls(this.app);
  }

  _bindSpeechTutorControls() {
    bindSpeechTutorControls(this.app);
  }

  _bindCameraAndAudioControls() {
    bindCameraAndAudioControls(this.app);
  }

  _bindEsp32TftRotation() {
    bindEsp32TftRotation(this.app);
  }

  _bindTranslationAndDialogueControls() {
    bindTranslationAndDialogueControls(this.app);
  }

  _bindModalsAndTutorControls() {
    bindModalsAndTutorControls(this.app);
  }

  _bindIotDiagnostics() {
    bindIotDiagnostics(this.app);
  }

  _isShortcutBlockedElement(el) {
    return isShortcutBlockedElement(el);
  }

  _isEditableElement(el) {
    return isEditableElement(el);
  }

  _isInteractiveElement(el) {
    return isInteractiveElement(el);
  }

  _bindVirtualKeyboardHandling() {
    bindVirtualKeyboardHandling(this);
  }

  _bindMobileStatusMirror() {
    bindMobileStatusMirror(this.app);
  }

  _bindMobileTranslateModeSwitch() {
    bindMobileTranslateModeSwitch(this.app);
  }

  _bindMobileDualPaneTabs() {
    bindMobileDualPaneTabs(this.app);
  }

  _bindMobileCollapseGroups() {
    bindMobileCollapseGroups();
  }

  _bindKeyboardShortcuts() {
    bindKeyboardShortcuts(this);
  }

  _isModalOpen(modalEl) {
    return isModalOpen(modalEl);
  }

  handleAndroidBack() {
    return handleAndroidBack(this);
  }

  _bindAndroidBackNavigation() {
    bindAndroidBackNavigation(this);
  }

  handleAndroidAppLifecycle(state) {
    return handleAndroidAppLifecycle(this.app, state);
  }

  _bindAndroidAppLifecycle() {
    bindAndroidAppLifecycle(this);
  }

  checkSoftApNetworkHint(targetUrlOrIp = '') {
    return checkSoftApNetworkHint(this.app, targetUrlOrIp);
  }

  _bindSoftApNetworkHint() {
    bindSoftApNetworkHint(this);
  }
}
