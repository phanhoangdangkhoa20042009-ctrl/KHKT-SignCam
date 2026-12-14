/**
 * TabLifecycleManager: Quản lý vòng đời tab trung tâm (Sleep/Wakeup Protocol)
 * Triệt tiêu hoàn toàn render loop khi tab ẩn hoặc chuyển mode.
 * Theo PLAN.md TRỤ CỘT 3: Tab Lifecycle Sleep Mode.
 */

export class TabLifecycleManager {
  constructor() {
    this.activeMode = null;
    this.modules = new Map(); // modeId -> { onActivate, onDeactivate, onDispose }
    this._transitioning = false;
  }

  /**
   * Đăng ký module cho một mode
   * @param {string} modeId - ID của mode (UserModes.*)
   * @param {Object} module - { onActivate, onDeactivate, onDispose }
   */
  register(modeId, module) {
    if (!modeId || typeof module !== 'object') {
      throw new Error('TabLifecycleManager.register: modeId và module object bắt buộc');
    }
    const required = ['onActivate', 'onDeactivate', 'onDispose'];
    for (const fn of required) {
      if (typeof module[fn] !== 'function') {
        throw new Error(`TabLifecycleManager.register: module.${fn} phải là function`);
      }
    }
    this.modules.set(modeId, module);
  }

  /**
   * Hủy đăng ký mode
   */
  unregister(modeId) {
    this.modules.delete(modeId);
  }

  /**
   * Chuyển mode: Deactivate mode cũ -> Activate mode mới
   * @param {string} newModeId
   * @returns {Promise<void>}
   */
  async switchMode(newModeId) {
    if (this._transitioning) {
      console.warn('[TabLifecycleManager] Đang chuyển mode, bỏ qua:', newModeId);
      return;
    }
    if (this.activeMode === newModeId) return;

    this._transitioning = true;

    try {
      // 1. NGỦ ĐÔNG TRIỆT ĐỂ TAB HIỆN TẠI
      if (this.activeMode && this.modules.has(this.activeMode)) {
        const prevMod = this.modules.get(this.activeMode);
        console.log('[TabLifecycleManager] Deactivating:', this.activeMode);
        await prevMod.onDeactivate();
      }

      // 2. KÍCH HOẠT DUY NHẤT TAB MỚI
      if (this.modules.has(newModeId)) {
        const nextMod = this.modules.get(newModeId);
        console.log('[TabLifecycleManager] Activating:', newModeId);
        await nextMod.onActivate();
        this.activeMode = newModeId;
      } else {
        console.warn('[TabLifecycleManager] Mode chưa đăng ký:', newModeId);
        this.activeMode = newModeId;
      }
    } finally {
      this._transitioning = false;
    }
  }

  /**
   * Dispose mode hiện tại (khi unload app)
   */
  async disposeCurrent() {
    if (this.activeMode && this.modules.has(this.activeMode)) {
      const mod = this.modules.get(this.activeMode);
      await mod.onDispose();
    }
    this.activeMode = null;
  }

  /**
   * Lấy mode hiện tại
   */
  getActiveMode() {
    return this.activeMode;
  }

  /**
   * Kiểm tra mode đã đăng ký chưa
   */
  hasMode(modeId) {
    return this.modules.has(modeId);
  }

  /**
   * Lấy danh sách mode đã đăng ký
   */
  getRegisteredModes() {
    return Array.from(this.modules.keys());
  }
}

// Singleton instance
export const tabLifecycleManager = new TabLifecycleManager();
export default TabLifecycleManager;