/**
 * Trợ giúp tích hợp Beam Search và quản lý trạng thái mệnh đề cho SentenceBuilder.
 * Tách riêng logic chuẩn hóa tham số, chuẩn hóa ứng viên, đồng bộ hồi tố và chốt câu.
 */

export function getNowTimestamp() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/**
 * Giải mã chữ ký đa hình của addBeamStep:
 *   - addBeamStep(candidates, timestamp, options)
 *   - addBeamStep(candidates, { nmm, grammaticalMarker, directionalAgreement, timestamp })
 */
export function resolveBeamStepArgs(timestampOrOptions, maybeOptions) {
  let timestamp = getNowTimestamp();
  let options = {};
  if (typeof timestampOrOptions === 'number' && Number.isFinite(timestampOrOptions)) {
    timestamp = timestampOrOptions;
    options = maybeOptions || {};
  } else if (timestampOrOptions && typeof timestampOrOptions === 'object') {
    options = timestampOrOptions;
    if (typeof options.timestamp === 'number' && Number.isFinite(options.timestamp)) {
      timestamp = options.timestamp;
    }
  }
  return { timestamp, options };
}

/**
 * Chuẩn hóa danh sách ứng viên Top-K đầu vào cho VslBeamSearchDecoder.
 */
export function normalizeBeamCandidates(candidates, canonicalizeFn) {
  const rawList = Array.isArray(candidates) ? candidates : (candidates ? [candidates] : []);
  const normalizedCandidates = [];
  for (let i = 0; i < rawList.length; i++) {
    const c = rawList[i];
    if (!c) continue;
    const rawTok = typeof c === 'string' ? c : (c.token || c.label);
    const canonical = canonicalizeFn(rawTok);
    if (!canonical) continue;
    const conf = typeof c === 'object'
      ? (c.confidence !== undefined ? c.confidence : c.prob)
      : 0.85;
    normalizedCandidates.push({
      token: canonical,
      label: canonical,
      confidence: typeof conf === 'number' && Number.isFinite(conf) ? conf : undefined,
      distance: typeof c === 'object' ? c.distance : undefined,
      spatialRegion: typeof c === 'object' ? c.spatialRegion : undefined
    });
  }
  return normalizedCandidates;
}

/**
 * Đồng bộ hồi tố toàn bộ chuỗi giả thuyết tốt nhất của Beam Search vào recentTokens
 * (khử lặp liền kề khi người dùng giữ nguyên 1 cử chỉ liên tiếp).
 */
export function syncBeamHypothesisTokens(bestHypTokens, prevEntries, { timestamp, marker, directionalAgreement }) {
  const syncedTokens = [];
  for (let i = 0; i < bestHypTokens.length; i++) {
    const tok = bestHypTokens[i];
    if (syncedTokens.length > 0 && syncedTokens[syncedTokens.length - 1].token === tok) {
      continue;
    }
    const isLast = i === bestHypTokens.length - 1;
    const prevEntry = prevEntries[i];
    syncedTokens.push({
      token: tok,
      timestamp: isLast ? timestamp : (prevEntry?.timestamp ?? timestamp),
      marker: isLast ? marker : (prevEntry?.marker ?? null),
      directionalAgreement: isLast ? directionalAgreement : (prevEntry?.directionalAgreement ?? null)
    });
  }
  return syncedTokens;
}

/**
 * Định dạng bản ghi mệnh đề đã chốt với dấu câu chuẩn và danh sách beamTokens.
 */
export function buildCommittedClauseRecord(result, finalizedHyp, commitTs) {
  if (!result) return null;

  let committedText = result.text || '';
  if (committedText && !/[.!?]$/.test(committedText)) {
    committedText += '.';
  }

  return {
    ...result,
    text: committedText,
    committed: true,
    timestamp: commitTs,
    beamTokens: finalizedHyp?.tokens?.length ? finalizedHyp.tokens : [...result.rawTokens]
  };
}
