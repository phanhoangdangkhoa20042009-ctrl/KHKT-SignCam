/**
 * Hardware Communication Protocol
 * Định dạng gói tin giao tiếp giữa Web App / Mobile App và ESP32-S3 qua WebSocket và BLE
 */

export const CmdType = {
  // Yêu cầu frame camera
  PULL_FRAME: 'f',

  // Điều khiển độ sáng LED hồng ngoại IR [0 -> 255]
  SET_IR: 'ir',

  // Lệnh phát âm qua loa I2S (MAX98357A) trên mũ
  PLAY_SPEECH: 'play',

  // Đo pin & trạng thái sạc
  GET_BATTERY: 'bat',

  // Chuyển đổi trạng thái mic I2S
  MIC_CONTROL: 'mic'
};

export function encodeCommand(cmd, payload = '') {
  if (payload === '') return cmd;
  return `${cmd}:${payload}`;
}

export function parseMessage(data) {
  if (typeof data !== 'string') {
    return { type: 'binary', buffer: data };
  }

  const colonIdx = data.indexOf(':');
  if (colonIdx === -1) {
    return { type: data, value: null };
  }

  const type = data.slice(0, colonIdx);
  const value = data.slice(colonIdx + 1);
  return { type, value };
}
